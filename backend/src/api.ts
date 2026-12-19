import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import multer from "multer";
import type { PoolClient } from "pg";
import { z } from "zod";
import { writeAuditEvent } from "./audit.js";
import { assertApiSecrets, getConfig, isGmailInboxConfigured, isMicrosoft365Configured } from "./config.js";
import { createDatabase } from "./database.js";
import { registerLegalPages } from "./legal.js";
import { logger } from "./logger.js";
import { createMailer } from "./mailer.js";
import { startOwnerEmailAlertPolling } from "./owner-alerts.js";
import { createInboundQueue, createQueueConnection } from "./queue.js";
import { inboundEmailSchema, verifyWebhookSignature } from "./inbound-email.js";
import { emailCategories } from "./email-classification.js";
import {
  adaptMailgunInboundJson,
  adaptPostmarkInbound,
  adaptSendGridInbound,
  verifyBasicAuthorization,
  verifyMailgunJsonSignature,
} from "./providers.js";
import { createSquarePaymentLink, parseSquarePaymentEvent, verifySquareWebhookSignature } from "./square.js";
import { orderInquirySchema, validateDesignUpload } from "./order-inquiry.js";
import { customerFeedbackSchema, formatFeedbackAlert } from "./customer-feedback.js";
import { websiteAnalyticsEventSchema, websiteAnalyticsRetentionDays } from "./web-analytics.js";
import {
  addSiteImage,
  cleanAltText,
  detectImageType,
  getSiteImageFile,
  listSiteImages,
  maxGalleryImages,
  maxSiteImageBytes,
  removeSiteImages,
} from "./site-images.js";
import {
  applySiteTextChanges,
  loadSiteTextOverrides,
  proposeSiteTextChanges,
  siteTextChangeSchema,
  siteTextFields,
  undoLastSiteTextChange,
  validateSiteTextChanges,
} from "./site-content.js";

const config = getConfig();
assertApiSecrets(config);
const database = createDatabase(config);
const redis = createQueueConnection(config);
const queue = createInboundQueue(redis);
const mailer = createMailer(config);
const app = express();
app.set("trust proxy", 1);
const attachmentContentTypes: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  pdf: "application/pdf",
  svg: "image/svg+xml",
  ai: "application/postscript",
};
const s3 = new S3Client({
  region: config.S3_REGION || undefined,
  endpoint: config.S3_ENDPOINT || undefined,
  forcePathStyle: config.S3_FORCE_PATH_STYLE,
  ...(config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY
    ? { credentials: { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY } }
    : {}),
});
const stopOwnerEmailAlertPolling = startOwnerEmailAlertPolling({
  pool: database.pool,
  mailer,
  loadDesignAttachment: async (objectKey, fileName) => {
    if (!objectKey || !fileName) {
      throw new Error("Order inquiry design attachment metadata is missing");
    }
    const object = await s3.send(new GetObjectCommand({
      Bucket: config.S3_BUCKET,
      Key: objectKey,
    }));
    if (!object.Body) throw new Error("Order inquiry design attachment is unavailable");
    return {
      filename: fileName.replace(/[^\w.-]/g, "_"),
      content: Buffer.from(await object.Body.transformToByteArray()),
      contentType: attachmentContentTypes[fileName.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream",
    };
  },
});

app.disable("x-powered-by");
app.use(helmet());
const configuredOrigins = config.API_CORS_ALLOWED_ORIGINS
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const allowedBrowserOrigins = configuredOrigins.length
  ? new Set(configuredOrigins)
  : config.NODE_ENV === "production"
    ? new Set<string>()
    : new Set(["http://localhost:8081", "http://127.0.0.1:8081"]);
app.use((request, response, next) => {
  const origin = request.header("origin");
  if (origin) {
    if (!allowedBrowserOrigins.has(origin)) {
      response.status(403).json({ error: "Website origin is not allowed" });
      return;
    }
    response.setHeader("Access-Control-Allow-Origin", origin);
    response.setHeader("Vary", "Origin");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  if (request.method === "OPTIONS") {
    response.sendStatus(204);
    return;
  }
  next();
});

const webhookLimiter = rateLimit({
  windowMs: 60_000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const adminLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const orderInquiryLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const feedbackLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const websiteAnalyticsLimiter = rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const parseSendGridForm = multer({
  storage: multer.memoryStorage(),
  limits: { fields: 30, fieldSize: 256 * 1024, files: 0, parts: 30 },
}).none();
const parseOrderInquiryForm = multer({
  storage: multer.memoryStorage(),
  limits: { fields: 20, fieldSize: 4096, files: 1, fileSize: 10 * 1024 * 1024, parts: 21 },
});

const orderStorageConfigured = () => Boolean(config.S3_BUCKET && config.S3_REGION);

const enqueueInboundEmail = async (email: Parameters<typeof queue.add>[1]) => {
  const jobId = `inbound-${createHash("sha256").update(email.id).digest("hex")}`;
  await queue.add("process-email", email, { jobId });
  logger.info({ event: "webhook.accepted", jobId }, "Inbound email queued");
  return jobId;
};

const requireProviderBasicAuth = (username: string, password: string) =>
  (request: Request, response: Response, next: NextFunction) => {
    if (verifyBasicAuthorization({
      authorization: request.header("authorization"),
      username,
      password,
    })) {
      next();
      return;
    }
    response.setHeader("WWW-Authenticate", 'Basic realm="Inbound email webhook"');
    response.status(username && password ? 401 : 503).json({
      error: username && password ? "Unauthorized webhook" : "Provider webhook is not configured",
    });
  };

const acceptProviderEmail = async (
  result: ReturnType<typeof adaptPostmarkInbound>,
  provider: string,
  response: Response,
  acceptedStatus = 202,
) => {
  if (result.status === "unsupported_attachments") {
    response.status(422).json({ error: "This webhook currently accepts email without attachments" });
    return;
  }
  if (result.status === "invalid") {
    response.status(400).json({ error: `Invalid ${provider} inbound email payload` });
    return;
  }
  const jobId = await enqueueInboundEmail(result.email);
  response.status(acceptedStatus).json({ status: "accepted", id: jobId });
};

const squareConfigured = () =>
  Boolean(
    config.SQUARE_ACCESS_TOKEN &&
    config.SQUARE_LOCATION_ID &&
    config.SQUARE_MERCHANT_ID &&
    config.SQUARE_WEBHOOK_SIGNATURE_KEY &&
    config.SQUARE_WEBHOOK_NOTIFICATION_URL,
  );

const makeSquarePaymentLink = async ({
  quoteId,
  description,
  amountCents,
}: {
  quoteId: string;
  description: string;
  amountCents: number;
}) =>
  createSquarePaymentLink({
    accessToken: config.SQUARE_ACCESS_TOKEN,
    environment: config.SQUARE_ENVIRONMENT,
    apiVersion: config.SQUARE_API_VERSION,
    locationId: config.SQUARE_LOCATION_ID,
    idempotencyKey: quoteId,
    description,
    amountCents,
    currency: "USD",
    redirectUrl: config.SQUARE_CHECKOUT_REDIRECT_URL,
  });

const createQuotePaymentRequest = async ({
  quoteId,
  amountCents,
  paymentKind,
  description,
}: {
  quoteId: string;
  amountCents: number;
  paymentKind: "full" | "deposit" | "installment";
  description: string;
}) => {
  const paymentRequestId = randomUUID();
  await database.pool.query(
    `INSERT INTO quote_payment_links (id, quote_id, amount_cents, payment_kind)
     VALUES ($1, $2, $3, $4)`,
    [paymentRequestId, quoteId, amountCents, paymentKind],
  );

  try {
    const squareLink = await makeSquarePaymentLink({
      quoteId: paymentRequestId,
      description,
      amountCents,
    });
    await database.pool.query(
      `UPDATE quote_payment_links
       SET status = 'awaiting_payment',
           square_order_id = $2,
           square_payment_link_id = $3,
           payment_url = $4
       WHERE id = $1`,
      [paymentRequestId, squareLink.orderId, squareLink.paymentLinkId, squareLink.paymentUrl],
    );
    await writeAuditEvent(database.pool, {
      eventType: "quote.payment_link_created",
      entityType: "quote_payment_link",
      entityId: paymentRequestId,
      metadata: { squareOrderId: squareLink.orderId, amountCents, paymentKind },
    });
    return { id: paymentRequestId, status: "awaiting_payment", paymentUrl: squareLink.paymentUrl };
  } catch (error) {
    await database.pool.query(
      `UPDATE quote_payment_links SET status = 'payment_link_failed' WHERE id = $1`,
      [paymentRequestId],
    ).catch((updateError: unknown) => {
      logger.error({ err: updateError, paymentRequestId }, "Could not update failed Square payment link");
    });
    throw error;
  }
};

registerLegalPages(app);

app.get("/healthz", (_request, response) => {
  response.status(200).json({ status: "ok" });
});

app.get("/readyz", async (_request, response) => {
  try {
    await Promise.all([database.pool.query("SELECT 1"), redis.ping()]);
    response.status(200).json({ status: "ready" });
  } catch {
    response.status(503).json({ status: "not_ready" });
  }
});

app.post(
  "/public/order-inquiries",
  orderInquiryLimiter,
  (_request, response, next) => {
    if (!orderStorageConfigured()) {
      response.status(503).json({ error: "Order submissions are not configured" });
      return;
    }
    next();
  },
  parseOrderInquiryForm.single("design_file"),
  async (request: Request, response: Response, next: NextFunction) => {
    if (typeof request.body?.website === "string" && request.body.website.trim()) {
      response.status(202).json({ status: "received" });
      return;
    }
    const fields = orderInquirySchema.safeParse({
      name: request.body?.name,
      email: request.body?.email,
      phone: request.body?.phone ?? "",
      orderType: request.body?.orderType,
      garment: request.body?.garment ?? "",
      quantity: request.body?.quantity,
      color: request.body?.color ?? "",
      size: request.body?.size ?? "",
      notes: request.body?.notes ?? "",
      rush: request.body?.rush,
    });
    if (!fields.success) {
      response.status(400).json({
        error: "Check the order details and try again",
        fields: fields.error.issues.map(({ path, message }) => ({ field: path[0], message })),
      });
      return;
    }
    const file = request.file;
    if (!file) {
      response.status(400).json({ error: "A design file is required" });
      return;
    }
    const validatedFile = validateDesignUpload({
      fileName: file.originalname,
      buffer: file.buffer,
    });
    if (!validatedFile) {
      response.status(400).json({ error: "Upload a valid PNG, JPG, PDF, AI, or SVG file up to 10 MB" });
      return;
    }

    const inquiryId = randomUUID();
    const objectKey = `order-inquiries/${inquiryId}/design.${validatedFile.extension}`;
    const { name, email, phone, orderType, garment, quantity, color, size, notes, rush } = fields.data;
    const alertSubject = `New order inquiry${rush === "true" ? " (RUSH)" : ""}: ${name} - ${orderType}`;
    const alertText = [
      "A new order inquiry was received.",
      "",
      `Name: ${name}`,
      `Email: ${email}`,
      `Phone: ${phone || "-"}`,
      `Order type: ${orderType}`,
      `Garment: ${garment || "-"}`,
      `Quantity: ${quantity}`,
      `Color: ${color || "-"}`,
      `Size details: ${size || "-"}`,
      `Rush: ${rush === "true" ? "Yes" : "No"}`,
      `Notes: ${notes || "-"}`,
      `Design file attached: ${validatedFile.safeFileName} (${file.size} bytes)`,
      "",
      `Inquiry ID: ${inquiryId}`,
      "The design file is attached to this email for review. It also remains available through the protected admin API.",
    ].join("\n");
    try {
      await s3.send(new PutObjectCommand({
        Bucket: config.S3_BUCKET,
        Key: objectKey,
        Body: file.buffer,
        ContentType: "application/octet-stream",
      }), { abortSignal: AbortSignal.timeout(90_000) });
    } catch (error) {
      logger.error({ err: error, inquiryId }, "Could not store order design upload");
      await s3.send(new DeleteObjectCommand({
        Bucket: config.S3_BUCKET,
        Key: objectKey,
      }), { abortSignal: AbortSignal.timeout(10_000) }).catch((cleanupError: unknown) => {
        logger.error({ err: cleanupError, inquiryId }, "Could not clean up a failed order design upload");
      });
      response.status(502).json({ error: "The design upload could not be stored; please try again" });
      return;
    }

    let client: PoolClient;
    try {
      client = await database.pool.connect();
    } catch (error) {
      await s3.send(new DeleteObjectCommand({
        Bucket: config.S3_BUCKET,
        Key: objectKey,
      }), { abortSignal: AbortSignal.timeout(10_000) }).catch((cleanupError: unknown) => {
        logger.error({ err: cleanupError, inquiryId }, "Could not clean up an unlinked order design upload");
      });
      next(error);
      return;
    }
    let transactionOpen = false;
    let commitAttempted = false;
    try {
      await client.query("BEGIN");
      transactionOpen = true;
      await client.query(
        `INSERT INTO order_inquiries
           (id, customer_name, customer_email, phone, order_type, garment,
            quantity, color, size_details, notes, rush_order, design_object_key,
            design_file_name, design_file_size)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          inquiryId,
          fields.data.name,
          fields.data.email,
          fields.data.phone,
          fields.data.orderType,
          fields.data.garment,
          fields.data.quantity,
          fields.data.color,
          fields.data.size,
          fields.data.notes,
          fields.data.rush === "true",
          objectKey,
          validatedFile.safeFileName,
          file.size,
        ],
      );
      await client.query(
        `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
         VALUES ('order.inquiry_received', 'order_inquiry', $1, $2::jsonb)
         ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
        [inquiryId, JSON.stringify({
          orderType: fields.data.orderType,
          quantity: fields.data.quantity,
          designFileSize: file.size,
        })],
      );
      if (mailer.ownerAlertEmail) {
        await client.query(
          `INSERT INTO owner_email_alerts
             (id, inquiry_id, recipient_email, subject, body_text)
           VALUES ($1, $2, $3, $4, $5)`,
          [randomUUID(), inquiryId, mailer.ownerAlertEmail, alertSubject, alertText],
        );
      }
      commitAttempted = true;
      await client.query("COMMIT");
      transactionOpen = false;
      response.status(201).json({ id: inquiryId, status: "received" });
    } catch (error) {
      if (transactionOpen) await client.query("ROLLBACK").catch(() => undefined);
      if (commitAttempted) {
        logger.error({ err: error, inquiryId }, "Order submission commit outcome is uncertain; retaining design upload");
      } else {
        await s3.send(new DeleteObjectCommand({
          Bucket: config.S3_BUCKET,
          Key: objectKey,
        }), { abortSignal: AbortSignal.timeout(10_000) }).catch((cleanupError: unknown) => {
          logger.error({ err: cleanupError, inquiryId }, "Could not clean up an unlinked order design upload");
        });
      }
      next(error);
    } finally {
      client.release();
    }
  },
);

app.post(
  "/webhooks/inbound-email",
  webhookLimiter,
  express.raw({ type: "application/json", limit: "256kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    try {
      if (!Buffer.isBuffer(request.body)) {
        response.status(415).json({ error: "Expected application/json" });
        return;
      }
      const validSignature = verifyWebhookSignature({
        rawBody: request.body,
        timestamp: request.header("x-webhook-timestamp"),
        signature: request.header("x-webhook-signature"),
        secret: config.INBOUND_WEBHOOK_SECRET,
      });
      if (!validSignature) {
        response.status(401).json({ error: "Invalid webhook signature" });
        return;
      }

      let payload: unknown;
      try {
        payload = JSON.parse(request.body.toString("utf8"));
      } catch {
        response.status(400).json({ error: "Invalid JSON payload" });
        return;
      }
      const parsed = inboundEmailSchema.safeParse(payload);
      if (!parsed.success) {
        response.status(400).json({ error: "Invalid inbound email payload" });
        return;
      }

      const email = {
        ...parsed.data,
        receivedAt: parsed.data.receivedAt ?? new Date().toISOString(),
      };
      const jobId = await enqueueInboundEmail(email);
      response.status(202).json({ status: "accepted", id: jobId });
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/webhooks/inbound-email/mailgun.json",
  webhookLimiter,
  express.raw({ type: "application/json", limit: "256kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    try {
      if (!config.MAILGUN_WEBHOOK_SIGNING_KEY) {
        response.status(503).json({ error: "Mailgun webhook is not configured" });
        return;
      }
      if (!Buffer.isBuffer(request.body)) {
        response.status(415).json({ error: "Expected application/json" });
        return;
      }
      if (!verifyMailgunJsonSignature({
        rawBody: request.body,
        timestamp: request.header("x-mailgun-timestamp"),
        signature: request.header("x-mailgun-signature"),
        signingKey: config.MAILGUN_WEBHOOK_SIGNING_KEY,
      })) {
        response.status(401).json({ error: "Invalid Mailgun signature" });
        return;
      }

      let payload: unknown;
      try {
        payload = JSON.parse(request.body.toString("utf8"));
      } catch {
        response.status(400).json({ error: "Invalid JSON payload" });
        return;
      }
      await acceptProviderEmail(
        adaptMailgunInboundJson({ payload, rawBody: request.body }),
        "Mailgun",
        response,
        200,
      );
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/webhooks/inbound-email/postmark",
  webhookLimiter,
  requireProviderBasicAuth(config.POSTMARK_WEBHOOK_USER, config.POSTMARK_WEBHOOK_PASSWORD),
  express.raw({ type: "application/json", limit: "256kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    try {
      if (!Buffer.isBuffer(request.body)) {
        response.status(415).json({ error: "Expected application/json" });
        return;
      }
      let payload: unknown;
      try {
        payload = JSON.parse(request.body.toString("utf8"));
      } catch {
        response.status(400).json({ error: "Invalid JSON payload" });
        return;
      }
      await acceptProviderEmail(adaptPostmarkInbound(payload), "Postmark", response, 200);
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/webhooks/inbound-email/sendgrid",
  webhookLimiter,
  requireProviderBasicAuth(config.SENDGRID_WEBHOOK_USER, config.SENDGRID_WEBHOOK_PASSWORD),
  (request: Request, response: Response, next: NextFunction) => {
    if (request.is("multipart/form-data")) {
      parseSendGridForm(request, response, next);
      return;
    }
    express.urlencoded({ extended: false, limit: "256kb", parameterLimit: 30 })(
      request,
      response,
      next,
    );
  },
  async (request: Request, response: Response, next: NextFunction) => {
    try {
      await acceptProviderEmail(adaptSendGridInbound(request.body), "SendGrid", response, 200);
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/webhooks/square/payments",
  webhookLimiter,
  express.raw({ type: "application/json", limit: "256kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    try {
      if (
        !config.SQUARE_MERCHANT_ID ||
        !config.SQUARE_WEBHOOK_SIGNATURE_KEY ||
        !config.SQUARE_WEBHOOK_NOTIFICATION_URL
      ) {
        response.status(503).json({ error: "Square webhook signature, URL, and merchant are not configured" });
        return;
      }
      if (!Buffer.isBuffer(request.body)) {
        response.status(415).json({ error: "Expected application/json" });
        return;
      }
      if (!verifySquareWebhookSignature({
        rawBody: request.body,
        signature: request.header("x-square-hmacsha256-signature"),
        signatureKey: config.SQUARE_WEBHOOK_SIGNATURE_KEY,
        notificationUrl: config.SQUARE_WEBHOOK_NOTIFICATION_URL,
      })) {
        response.status(401).json({ error: "Invalid Square webhook signature" });
        return;
      }

      let rawEvent: unknown;
      try {
        rawEvent = JSON.parse(request.body.toString("utf8"));
      } catch {
        response.status(400).json({ error: "Invalid JSON payload" });
        return;
      }
      const event = parseSquarePaymentEvent(rawEvent);
      if (!event) {
        response.status(400).json({ error: "Invalid Square event payload" });
        return;
      }
      if (config.SQUARE_MERCHANT_ID && event.merchantId !== config.SQUARE_MERCHANT_ID) {
        response.status(401).json({ error: "Square merchant does not match configuration" });
        return;
      }

      const client = await database.pool.connect();
      try {
        await client.query("BEGIN");
        const insertedEvent = await client.query(
          `INSERT INTO square_webhook_events (event_id, event_type)
           VALUES ($1, $2)
           ON CONFLICT (event_id) DO NOTHING
           RETURNING event_id`,
          [event.eventId, event.eventType],
        );
        if (!insertedEvent.rowCount) {
          await client.query("COMMIT");
          response.status(200).json({ status: "duplicate_ignored" });
          return;
        }

        const payment = event.payment;
        if (event.eventType === "payment.updated" && payment?.status === "COMPLETED" && payment.order_id) {
          const paymentRequestResult = await client.query<{
            id: string;
            quote_id: string;
            amount_cents: string;
            currency: string;
            payment_status: string;
            square_payment_id: string | null;
            quote_status: string;
            paid_amount_cents: string;
            total_amount_cents: string;
          }>(
            `SELECT p.id, p.quote_id, p.amount_cents, p.status AS payment_status,
                    p.square_payment_id, q.currency, q.status AS quote_status,
                    q.paid_amount_cents, q.total_amount_cents
             FROM quote_payment_links p
             JOIN customer_quotes q ON q.id = p.quote_id
             WHERE p.square_order_id = $1
             FOR UPDATE OF p, q`,
            [payment.order_id],
          );
          const paymentRequest = paymentRequestResult.rows[0];
          if (!paymentRequest) {
            await client.query(
              `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
               VALUES ('payment.unmatched', 'square_order', $1, $2::jsonb)
               ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
              [payment.order_id, JSON.stringify({ eventId: event.eventId })],
            );
          } else if (
            !payment.amount_money ||
            payment.amount_money.amount !== Number(paymentRequest.amount_cents) ||
            payment.amount_money.currency !== paymentRequest.currency ||
            Number(paymentRequest.paid_amount_cents) + payment.amount_money.amount >
              Number(paymentRequest.total_amount_cents)
          ) {
            await client.query(
              `UPDATE quote_payment_links SET status = 'payment_review_required'
               WHERE id = $1 AND status <> 'paid'`,
              [paymentRequest.id],
            );
            await client.query(
              `UPDATE customer_quotes
               SET status = 'payment_review_required', updated_at = now()
               WHERE id = $1`,
              [paymentRequest.quote_id],
            );
            await client.query(
              `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
               VALUES ('payment.amount_mismatch', 'quote_payment_link', $1, $2::jsonb)
               ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
              [paymentRequest.id, JSON.stringify({
                eventId: event.eventId,
                paymentId: payment.id,
                receivedAmount: payment.amount_money?.amount ?? null,
                receivedCurrency: payment.amount_money?.currency ?? null,
              })],
            );
          } else if (paymentRequest.quote_status === "payment_review_required") {
            await client.query(
              `UPDATE quote_payment_links SET status = 'payment_review_required'
               WHERE id = $1 AND status <> 'paid'`,
              [paymentRequest.id],
            );
            await client.query(
              `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
               VALUES ('payment.review_required_payment_received', 'square_payment', $1, $2::jsonb)
               ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
              [payment.id, JSON.stringify({
                quotePaymentLinkId: paymentRequest.id,
                eventId: event.eventId,
                amountCents: payment.amount_money?.amount,
              })],
            );
          } else if (
            paymentRequest.payment_status === "paid" &&
            paymentRequest.square_payment_id !== payment.id
          ) {
            await client.query(
              `UPDATE quote_payment_links SET status = 'payment_review_required'
               WHERE id = $1`,
              [paymentRequest.id],
            );
            await client.query(
              `UPDATE customer_quotes
               SET status = 'payment_review_required', updated_at = now()
               WHERE id = $1`,
              [paymentRequest.quote_id],
            );
            await client.query(
              `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
               VALUES ('payment.reused_link_payment', 'square_payment', $1, $2::jsonb)
               ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
              [payment.id, JSON.stringify({
                quotePaymentLinkId: paymentRequest.id,
                eventId: event.eventId,
                originalPaymentId: paymentRequest.square_payment_id,
                amountCents: payment.amount_money?.amount,
              })],
            );
          } else if (paymentRequest.payment_status === "awaiting_payment") {
            await client.query(
              `UPDATE quote_payment_links
               SET status = 'paid', square_payment_id = $2, paid_at = now()
               WHERE id = $1`,
              [paymentRequest.id, payment.id],
            );
            const newPaidAmount = Number(paymentRequest.paid_amount_cents) +
              payment.amount_money.amount;
            const newQuoteStatus = newPaidAmount === Number(paymentRequest.total_amount_cents)
              ? "paid"
              : "partially_paid";
            await client.query(
              `UPDATE customer_quotes
               SET paid_amount_cents = $2,
                   status = $3,
                   paid_at = CASE WHEN $3 = 'paid' THEN now() ELSE NULL END,
                   updated_at = now()
               WHERE id = $1`,
              [paymentRequest.quote_id, newPaidAmount, newQuoteStatus],
            );
            await client.query(
              `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
               VALUES ('payment.completed', 'quote_payment_link', $1, $2::jsonb)
               ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
              [paymentRequest.id, JSON.stringify({ eventId: event.eventId, paymentId: payment.id })],
            );
          }
        }
        await client.query("COMMIT");
        response.status(200).json({ status: "received" });
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      next(error);
    }
  },
);

const requireAdmin = (request: Request, response: Response, next: NextFunction) => {
  const authorization = request.header("authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expected = Buffer.from(config.ADMIN_API_TOKEN);
  const received = Buffer.from(token);
  const authorized =
    received.length === expected.length && timingSafeEqual(received, expected);
  if (!authorized) {
    response.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
};

app.post(
  "/public/analytics/events",
  websiteAnalyticsLimiter,
  express.json({ limit: "1kb" }),
  async (request, response, next) => {
    const event = websiteAnalyticsEventSchema.safeParse(request.body);
    if (!event.success) {
      response.status(400).json({ error: "Invalid website analytics event" });
      return;
    }
    try {
      await database.pool.query(
        `INSERT INTO website_analytics_events
           (event_id, session_id, event_type, page, action, referrer_host)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (event_id) DO NOTHING`,
        [
          event.data.eventId,
          event.data.sessionId,
          event.data.eventType,
          event.data.page,
          event.data.action ?? null,
          event.data.referrerHost ?? null,
        ],
      );
      response.status(202).json({ status: "accepted" });
    } catch (error) {
      next(error);
    }
  },
);

app.get(
  "/admin/website-analytics",
  adminLimiter,
  requireAdmin,
  async (request, response, next) => {
    const params = z.object({ days: z.coerce.number().int().refine((value) => [7, 30, 90].includes(value)).default(30) })
      .safeParse(request.query);
    if (!params.success) {
      response.status(400).json({ error: "Choose an analytics period of 7, 30, or 90 days" });
      return;
    }
    try {
      const { days } = params.data;
      const [summary, daily, pages, actions, sources] = await Promise.all([
        database.pool.query(
          `SELECT count(DISTINCT session_id)::int AS sessions,
                  count(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
                  count(DISTINCT session_id) FILTER (WHERE event_type = 'form_start')::int AS form_starts,
                  count(DISTINCT session_id) FILTER (WHERE event_type = 'inquiry_submit')::int AS inquiries_submitted
           FROM website_analytics_events
           WHERE occurred_at >= now() - ($1::int * interval '1 day')`,
          [days],
        ),
        database.pool.query(
          `SELECT to_char(date_trunc('day', occurred_at), 'YYYY-MM-DD') AS day,
                  count(DISTINCT session_id)::int AS sessions,
                  count(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
                  count(*) FILTER (WHERE event_type = 'inquiry_submit')::int AS inquiries_submitted
           FROM website_analytics_events
           WHERE occurred_at >= now() - ($1::int * interval '1 day')
           GROUP BY date_trunc('day', occurred_at)
           ORDER BY date_trunc('day', occurred_at)`,
          [days],
        ),
        database.pool.query(
          `SELECT page,
                  count(*) FILTER (WHERE event_type = 'page_view')::int AS page_views,
                  count(DISTINCT session_id)::int AS sessions
           FROM website_analytics_events
           WHERE occurred_at >= now() - ($1::int * interval '1 day')
           GROUP BY page
           ORDER BY page_views DESC, page`,
          [days],
        ),
        database.pool.query(
          `SELECT event_type, action, count(*)::int AS events,
                  count(DISTINCT session_id)::int AS sessions
           FROM website_analytics_events
           WHERE occurred_at >= now() - ($1::int * interval '1 day')
             AND event_type IN ('navigation', 'cta_click')
           GROUP BY event_type, action
           ORDER BY events DESC, event_type, action`,
          [days],
        ),
        database.pool.query(
          `SELECT COALESCE(referrer_host, 'Direct / unknown') AS source,
                  count(DISTINCT session_id)::int AS sessions
           FROM website_analytics_events
           WHERE event_type = 'page_view'
             AND occurred_at >= now() - ($1::int * interval '1 day')
           GROUP BY referrer_host
           ORDER BY sessions DESC, source
           LIMIT 20`,
          [days],
        ),
      ]);
      const result = summary.rows[0] ?? { sessions: 0, page_views: 0, form_starts: 0, inquiries_submitted: 0 };
      response.setHeader("Cache-Control", "no-store");
      response.json({
        days,
        retentionDays: websiteAnalyticsRetentionDays,
        summary: result,
        daily: daily.rows,
        pages: pages.rows,
        actions: actions.rows,
        sources: sources.rows,
      });
    } catch (error) {
      next(error);
    }
  },
);

app.get(
  "/admin/customer-activity",
  adminLimiter,
  requireAdmin,
  async (request, response, next) => {
    const params = z.object({
      search: z.string().trim().max(200).default(""),
      kind: z.enum(["all", "email", "inquiry"]).default("all"),
      category: z.enum(["all", "unclassified", ...emailCategories]).default("all"),
      offset: z.coerce.number().int().min(0).max(1000000).default(0),
    }).safeParse(request.query);
    if (!params.success) {
      response.status(400).json({ error: "Invalid customer activity filters" });
      return;
    }
    const { search, kind, category, offset } = params.data;
    try {
      const result = await database.pool.query(
        `WITH activity AS (
           SELECT 'email'::text AS kind, i.id::text AS id, i.received_at,
                  i.sender_email AS customer_email, i.subject AS title,
                  COALESCE(c.corrected_category, c.category, 'unclassified') AS category,
                  jsonb_build_object('body', i.body_text, 'recipient', i.recipient_email,
                    'classificationReason', c.reason, 'correctedAt', c.corrected_at,
                    'draftStatus', d.status) AS details,
                  concat_ws(' ', i.sender_email, i.subject, i.body_text) AS search_text
           FROM inbound_emails i
           LEFT JOIN email_classifications c ON c.inbound_email_id = i.id
           LEFT JOIN email_reply_drafts d ON d.inbound_email_id = i.id
           UNION ALL
           SELECT 'inquiry', i.id::text, i.received_at, i.customer_email,
                  i.customer_name || ' - ' || i.order_type, 'website_inquiry',
                  jsonb_build_object('name', i.customer_name, 'phone', i.phone,
                    'orderType', i.order_type, 'garment', i.garment, 'quantity', i.quantity,
                    'color', i.color, 'sizeDetails', i.size_details, 'notes', i.notes,
                    'rush', i.rush_order, 'designFile', i.design_file_name,
                    'alertStatus', COALESCE(a.status, 'not_configured')),
                  concat_ws(' ', i.customer_name, i.customer_email, i.phone, i.order_type, i.garment, i.notes)
           FROM order_inquiries i
           LEFT JOIN owner_email_alerts a ON a.inquiry_id = i.id
         )
         SELECT kind, id, received_at, customer_email, title, category, details
         FROM activity
         WHERE ($1 = 'all' OR kind = $1)
           AND ($2 = 'all' OR category = $2)
           AND ($3 = '' OR position(lower($3) in lower(search_text)) > 0)
         ORDER BY received_at DESC, kind, id DESC
         LIMIT 51 OFFSET $4`,
        [kind, category, search, offset],
      );
      response.json({ items: result.rows.slice(0, 50), hasMore: result.rows.length > 50 });
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/admin/email/:id/classification",
  adminLimiter,
  requireAdmin,
  express.json({ limit: "2kb" }),
  async (request, response, next) => {
    const id = request.params.id;
    const body = z.object({ category: z.enum(emailCategories) }).strict().safeParse(request.body);
    if (typeof id !== "string" || !/^[1-9]\d{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n || !body.success) {
      response.status(400).json({ error: "Invalid classification correction" });
      return;
    }
    try {
      const result = await database.pool.query(
        `UPDATE email_classifications SET corrected_category = $2, corrected_at = now()
         WHERE inbound_email_id = $1 RETURNING inbound_email_id`,
        [id, body.data.category],
      );
      if (!result.rowCount) {
        response.status(404).json({ error: "Email classification not found" });
        return;
      }
      response.json({ status: "updated" });
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/public/feedback",
  feedbackLimiter,
  express.json({ limit: "16kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    const body = typeof request.body === "object" && request.body !== null
      ? request.body as Record<string, unknown>
      : {};
    if (typeof body.website === "string" && body.website.trim()) {
      response.status(202).json({ status: "received" });
      return;
    }
    const { website: _honeypot, ...answers } = body;
    const fields = customerFeedbackSchema.safeParse(answers);
    if (!fields.success) {
      response.status(400).json({
        error: "Check your answers and try again",
        fields: fields.error.issues.map(({ path, message }) => ({ field: path[0], message })),
      });
      return;
    }

    const feedbackId = randomUUID();
    const feedback = fields.data;
    const alert = formatFeedbackAlert(feedbackId, feedback);
    let client: PoolClient;
    try {
      client = await database.pool.connect();
    } catch (error) {
      next(error);
      return;
    }
    let transactionOpen = false;
    try {
      await client.query("BEGIN");
      transactionOpen = true;
      await client.query(
        `INSERT INTO customer_feedback
           (id, order_number, products, other_product, overall_rating, quality_rating,
            fit, love_most, improve, shop_again, customer_name, customer_email, phone,
            early_access, share_permission)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [
          feedbackId,
          feedback.orderNumber,
          feedback.products,
          feedback.otherProduct,
          feedback.overallRating,
          feedback.qualityRating,
          feedback.fit,
          feedback.loveMost,
          feedback.improve,
          feedback.shopAgain,
          feedback.name,
          feedback.email,
          feedback.phone,
          feedback.earlyAccess,
          feedback.sharePermission,
        ],
      );
      await client.query(
        `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
         VALUES ('feedback.received', 'customer_feedback', $1, $2::jsonb)
         ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
        [feedbackId, JSON.stringify({
          orderNumber: feedback.orderNumber,
          overallRating: feedback.overallRating,
          qualityRating: feedback.qualityRating,
        })],
      );
      if (mailer.ownerAlertEmail) {
        await client.query(
          `INSERT INTO owner_email_alerts
             (id, feedback_id, recipient_email, subject, body_text)
           VALUES ($1, $2, $3, $4, $5)`,
          [randomUUID(), feedbackId, mailer.ownerAlertEmail, alert.subject, alert.text],
        );
      }
      await client.query("COMMIT");
      transactionOpen = false;
      response.status(201).json({ id: feedbackId, status: "received" });
    } catch (error) {
      if (transactionOpen) await client.query("ROLLBACK").catch(() => undefined);
      next(error);
    } finally {
      client.release();
    }
  },
);

app.get(
  "/admin/feedback",
  adminLimiter,
  requireAdmin,
  async (_request, response, next) => {
    try {
      const result = await database.pool.query(
        `SELECT feedback.id, order_number, products, other_product, overall_rating,
                quality_rating, fit, love_most, improve, shop_again, customer_name,
                customer_email, phone, early_access, share_permission, received_at,
                COALESCE(alert.status, 'not_configured') AS owner_email_status,
                COALESCE(alert.attempts, 0) AS owner_email_attempts
         FROM customer_feedback AS feedback
         LEFT JOIN owner_email_alerts AS alert ON alert.feedback_id = feedback.id
         ORDER BY feedback.received_at DESC
         LIMIT 100`,
      );
      response.json({ feedback: result.rows });
    } catch (error) {
      next(error);
    }
  },
);

app.get(
  "/admin/order-inquiries",
  adminLimiter,
  requireAdmin,
  async (_request, response, next) => {
    try {
      const result = await database.pool.query(
        `SELECT inquiry.id, customer_name, customer_email, phone, order_type, garment,
                quantity, color, size_details, notes, rush_order,
                design_file_name, design_file_size, received_at,
                COALESCE(alert.status, 'not_configured') AS owner_email_status,
                COALESCE(alert.attempts, 0) AS owner_email_attempts
         FROM order_inquiries AS inquiry
         LEFT JOIN owner_email_alerts AS alert ON alert.inquiry_id = inquiry.id
         ORDER BY inquiry.received_at DESC
         LIMIT 100`,
      );
      response.json({ inquiries: result.rows });
    } catch (error) {
      next(error);
    }
  },
);

app.get(
  "/admin/email/status",
  adminLimiter,
  requireAdmin,
  async (_request, response, next) => {
    try {
      const gmailSync = await database.pool.query<{
        mailbox_address: string;
        last_received_at: Date;
        updated_at: Date;
      }>(
        `SELECT mailbox_address, last_received_at, updated_at
         FROM gmail_mail_sync
         ORDER BY updated_at DESC
         LIMIT 1`,
      );
      const lastGmailSync = gmailSync.rows[0];
      const gmailConfigured = isGmailInboxConfigured(config) || Boolean(lastGmailSync);
      const drafts = await database.pool.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM email_reply_drafts WHERE status = 'pending_review'",
      );
      const alerts = await database.pool.query<{ pending: string; failed: string }>(
        `SELECT count(*) FILTER (WHERE status IN ('pending', 'sending'))::text AS pending,
                count(*) FILTER (WHERE status = 'failed')::text AS failed
         FROM owner_email_alerts`,
      );
      const gmailSenderConfigured = Boolean(
        config.GMAIL_CLIENT_ID && config.GMAIL_CLIENT_SECRET && config.GMAIL_REFRESH_TOKEN,
      );
      const smtpConfigured = Boolean(config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASSWORD);
      response.json({
        inbound: {
          gmail: {
            configured: gmailConfigured,
            mailbox: config.GMAIL_INBOX_ADDRESS || lastGmailSync?.mailbox_address || null,
            lastReceivedAt: lastGmailSync?.last_received_at ?? null,
            lastSyncAt: lastGmailSync?.updated_at ?? null,
          },
          microsoft365: {
            configured: isMicrosoft365Configured(config),
            mailbox: isMicrosoft365Configured(config) ? config.MS365_INBOX_ADDRESS : null,
          },
          webhooks: {
            normalized: Boolean(config.INBOUND_WEBHOOK_SECRET),
            mailgun: Boolean(config.MAILGUN_WEBHOOK_SIGNING_KEY),
            postmark: Boolean(config.POSTMARK_WEBHOOK_USER && config.POSTMARK_WEBHOOK_PASSWORD),
            sendgrid: Boolean(config.SENDGRID_WEBHOOK_USER && config.SENDGRID_WEBHOOK_PASSWORD),
          },
        },
        outbound: {
          enabled: mailer.enabled,
          provider: !mailer.enabled ? "disabled" : gmailSenderConfigured ? "gmail_api" : smtpConfigured ? "smtp" : "unavailable",
          ownerAlertsEnabled: mailer.ownerAlertsEnabled,
        },
        pendingReplyDraftCount: Number(drafts.rows[0]?.count ?? 0),
        ownerEmailAlerts: {
          pending: Number(alerts.rows[0]?.pending ?? 0),
          failed: Number(alerts.rows[0]?.failed ?? 0),
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

app.get(
  "/admin/email/alerts",
  adminLimiter,
  requireAdmin,
  async (_request, response, next) => {
    try {
      const result = await database.pool.query(
        `SELECT id,
                CASE WHEN inquiry_id IS NOT NULL THEN 'order_inquiry'
                     WHEN feedback_id IS NOT NULL THEN 'customer_feedback'
                     ELSE 'inbound_email' END AS entity_type,
                COALESCE(inquiry_id::text, feedback_id::text, inbound_email_id::text) AS entity_id,
                status, attempts, last_error, created_at, updated_at, sent_at
         FROM owner_email_alerts
         ORDER BY created_at DESC
         LIMIT 100`,
      );
      response.json({ alerts: result.rows });
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/admin/email/alerts/:id/retry",
  adminLimiter,
  requireAdmin,
  async (request: Request, response: Response, next: NextFunction) => {
    const alertId = request.params.id;
    if (typeof alertId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(alertId)) {
      response.status(400).json({ error: "Invalid email alert ID" });
      return;
    }
    try {
      const result = await database.pool.query(
        `UPDATE owner_email_alerts
         SET status = 'pending', attempts = 0, next_attempt_at = now(),
             locked_until = NULL, last_error = NULL, updated_at = now()
         WHERE id = $1 AND status = 'failed'
         RETURNING id`,
        [alertId],
      );
      if (!result.rowCount) {
        response.status(404).json({ error: "Failed email alert not found" });
        return;
      }
      response.json({ id: alertId, status: "queued" });
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/admin/order-inquiries/:id/alert/retry",
  adminLimiter,
  requireAdmin,
  async (request: Request, response: Response, next: NextFunction) => {
    const inquiryId = request.params.id;
    if (typeof inquiryId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(inquiryId)) {
      response.status(400).json({ error: "Invalid order inquiry ID" });
      return;
    }
    try {
      const result = await database.pool.query(
        `UPDATE owner_email_alerts
         SET status = 'pending', attempts = 0, next_attempt_at = now(),
             locked_until = NULL, last_error = NULL, updated_at = now()
         WHERE inquiry_id = $1 AND status = 'failed'
         RETURNING inquiry_id`,
        [inquiryId],
      );
      if (!result.rowCount) {
        response.status(404).json({ error: "Failed owner email alert not found" });
        return;
      }
      response.json({ id: inquiryId, status: "queued" });
    } catch (error) {
      next(error);
    }
  },
);

app.get(
  "/admin/order-inquiries/:id/design",
  adminLimiter,
  requireAdmin,
  async (request: Request, response: Response, next: NextFunction) => {
    const inquiryId = request.params.id;
    if (typeof inquiryId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(inquiryId)) {
      response.status(400).json({ error: "Invalid order inquiry ID" });
      return;
    }
    try {
      const result = await database.pool.query<{
        design_object_key: string;
        design_file_name: string;
      }>(
        `SELECT design_object_key, design_file_name
         FROM order_inquiries
         WHERE id = $1`,
        [inquiryId],
      );
      const inquiry = result.rows[0];
      if (!inquiry) {
        response.status(404).json({ error: "Order inquiry not found" });
        return;
      }
      const object = await s3.send(new GetObjectCommand({
        Bucket: config.S3_BUCKET,
        Key: inquiry.design_object_key,
      }));
      if (!object.Body) {
        response.status(404).json({ error: "Design file is unavailable" });
        return;
      }
      const fileContents = Buffer.from(await object.Body.transformToByteArray());
      await writeAuditEvent(database.pool, {
        eventType: "order.design_downloaded",
        entityType: "order_inquiry",
        entityId: inquiryId,
        metadata: { designFileSize: fileContents.length },
      });
      const downloadName = inquiry.design_file_name.replace(/[^\w.-]/g, "_");
      response.setHeader("Content-Type", "application/octet-stream");
      response.setHeader("X-Content-Type-Options", "nosniff");
      response.setHeader(
        "Content-Disposition",
        `attachment; filename="${downloadName}"; filename*=UTF-8''${encodeURIComponent(inquiry.design_file_name)}`,
      );
      response.send(fileContents);
    } catch (error) {
      next(error);
    }
  },
);

const quoteSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerEmail: z.string().trim().email().max(254),
  description: z.string().trim().min(3).max(500),
  totalAmountCents: z.number().int().safe().min(1).max(100_000_000),
  firstPaymentAmountCents: z.number().int().safe().min(1).max(100_000_000),
  firstPaymentKind: z.enum(["full", "deposit"]),
}).strict().superRefine((quote, context) => {
  if (quote.firstPaymentAmountCents > quote.totalAmountCents) {
    context.addIssue({
      code: "custom",
      message: "Payment amount cannot exceed the approved quote total",
      path: ["firstPaymentAmountCents"],
    });
  }
  if (quote.firstPaymentKind === "full" && quote.firstPaymentAmountCents !== quote.totalAmountCents) {
    context.addIssue({
      code: "custom",
      message: "Full payment must equal the approved quote total",
      path: ["firstPaymentAmountCents"],
    });
  }
  if (quote.firstPaymentKind === "deposit" && quote.firstPaymentAmountCents >= quote.totalAmountCents) {
    context.addIssue({
      code: "custom",
      message: "Deposit must be less than the approved quote total",
      path: ["firstPaymentAmountCents"],
    });
  }
});

app.get("/admin/quotes", adminLimiter, requireAdmin, async (_request, response, next) => {
  try {
    const result = await database.pool.query(
      `SELECT q.id, q.customer_name, q.customer_email, q.description,
              q.total_amount_cents, q.paid_amount_cents, q.currency, q.status,
              q.created_at, q.paid_at,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'id', p.id,
                  'amount_cents', p.amount_cents,
                  'payment_kind', p.payment_kind,
                  'status', p.status,
                  'payment_url', p.payment_url,
                  'customer_email_status', p.customer_email_status,
                  'created_at', p.created_at,
                  'paid_at', p.paid_at
                ) ORDER BY p.created_at)
                FROM quote_payment_links p
                WHERE p.quote_id = q.id
              ), '[]'::json) AS payments
       FROM customer_quotes AS q
       ORDER BY q.created_at DESC
       LIMIT 100`,
    );
    response.json({ quotes: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post(
  "/admin/quotes",
  adminLimiter,
  requireAdmin,
  express.json({ limit: "12kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    const input = quoteSchema.safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Invalid quote details", details: input.error.issues.map(({ path, message }) => ({ path, message })) });
      return;
    }
    if (!squareConfigured()) {
      response.status(503).json({ error: "Square checkout and signed payment webhook are not fully configured" });
      return;
    }

    const quote = input.data;
    const quoteId = randomUUID();
    let quoteSaved = false;
    try {
      await database.pool.query(
        `INSERT INTO customer_quotes
           (id, customer_name, customer_email, description,
            total_amount_cents)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          quoteId,
          quote.customerName,
          quote.customerEmail,
          quote.description,
          quote.totalAmountCents,
        ],
      );
      quoteSaved = true;
      await writeAuditEvent(database.pool, {
        eventType: "quote.approved",
        entityType: "customer_quote",
        entityId: quoteId,
        metadata: { totalAmountCents: quote.totalAmountCents },
      });

      const paymentLink = await createQuotePaymentRequest({
        quoteId,
        description: quote.description,
        amountCents: quote.firstPaymentAmountCents,
        paymentKind: quote.firstPaymentKind,
      });
      response.status(201).json({
        id: quoteId,
        status: "awaiting_payment",
        totalAmountCents: quote.totalAmountCents,
        payment: paymentLink,
      });
    } catch (error) {
      if (!quoteSaved) {
        next(error);
        return;
      }
      logger.error({ err: error, quoteId }, "Could not create initial Square payment link");
      response.status(502).json({ error: "Quote was saved but its Square payment link could not be created", quoteId });
    }
  },
);

app.post(
  "/admin/quotes/:id/payment-links",
  adminLimiter,
  requireAdmin,
  express.json({ limit: "2kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    const quoteId = request.params.id;
    if (typeof quoteId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(quoteId)) {
      response.status(400).json({ error: "Invalid quote ID" });
      return;
    }
    if (!squareConfigured()) {
      response.status(503).json({ error: "Square checkout and signed payment webhook are not fully configured" });
      return;
    }
    const input = z.object({
      amountCents: z.number().int().safe().min(1).max(100_000_000),
    }).strict().safeParse(request.body);
    if (!input.success) {
      response.status(400).json({ error: "Provide a valid payment amount in cents" });
      return;
    }
    const client = await database.pool.connect();
    let paymentRequestId: string | undefined;
    let description = "";
    let paymentKind: "full" | "deposit" | "installment" = "installment";
    try {
      await client.query("BEGIN");
      const result = await client.query<{
        id: string;
        description: string;
        total_amount_cents: string;
        paid_amount_cents: string;
        currency: string;
        status: string;
      }>(
        `SELECT id, description, total_amount_cents, paid_amount_cents, currency, status
         FROM customer_quotes WHERE id = $1 FOR UPDATE`,
        [quoteId],
      );
      const quote = result.rows[0];
      if (!quote) {
        await client.query("ROLLBACK");
        response.status(404).json({ error: "Quote not found" });
        return;
      }
      if (quote.status === "paid" || quote.status === "payment_review_required") {
        await client.query("ROLLBACK");
        response.status(409).json({ error: "This quote cannot accept additional payments" });
        return;
      }
      const unresolved = await client.query(
        `SELECT 1 FROM quote_payment_links
         WHERE quote_id = $1 AND status IN ('payment_link_pending', 'payment_link_failed')
         LIMIT 1`,
        [quoteId],
      );
      if (unresolved.rowCount) {
        await client.query("ROLLBACK");
        response.status(409).json({ error: "Retry or resolve the existing failed payment link before creating another" });
        return;
      }
      const reserved = await client.query<{ amount_cents: string }>(
        `SELECT COALESCE(SUM(amount_cents), 0)::text AS amount_cents
         FROM quote_payment_links
         WHERE quote_id = $1 AND status = 'awaiting_payment'`,
        [quoteId],
      );
      const available = Number(quote.total_amount_cents) -
        Number(quote.paid_amount_cents) -
        Number(reserved.rows[0]?.amount_cents ?? "0");
      if (input.data.amountCents > available) {
        await client.query("ROLLBACK");
        response.status(400).json({ error: "Payment amount exceeds the unpaid, unreserved quote balance" });
        return;
      }
      paymentKind = quote.paid_amount_cents === "0" &&
        Number(quote.paid_amount_cents) + input.data.amountCents === Number(quote.total_amount_cents)
        ? "full"
        : quote.paid_amount_cents === "0" ? "deposit" : "installment";
      description = quote.description;
      paymentRequestId = randomUUID();
      await client.query(
        `INSERT INTO quote_payment_links (id, quote_id, amount_cents, payment_kind)
         VALUES ($1, $2, $3, $4)`,
        [paymentRequestId, quoteId, input.data.amountCents, paymentKind],
      );
      await client.query("COMMIT");

      const squareLink = await makeSquarePaymentLink({
        quoteId: paymentRequestId,
        description,
        amountCents: input.data.amountCents,
      });
      await database.pool.query(
        `UPDATE quote_payment_links
         SET status = 'awaiting_payment',
             square_order_id = $2,
             square_payment_link_id = $3,
             payment_url = $4
         WHERE id = $1`,
        [paymentRequestId, squareLink.orderId, squareLink.paymentLinkId, squareLink.paymentUrl],
      );
      await writeAuditEvent(database.pool, {
        eventType: "quote.payment_link_created",
        entityType: "quote_payment_link",
        entityId: paymentRequestId,
        metadata: { squareOrderId: squareLink.orderId, amountCents: input.data.amountCents, paymentKind },
      });
      response.status(201).json({
        id: paymentRequestId,
        quoteId,
        status: "awaiting_payment",
        paymentUrl: squareLink.paymentUrl,
      });
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      if (paymentRequestId) {
        const failedRequest = await database.pool.query(
          `UPDATE quote_payment_links SET status = 'payment_link_failed'
           WHERE id = $1 RETURNING id`,
          [paymentRequestId],
        ).catch((updateError: unknown) => {
          logger.error({ err: updateError, paymentRequestId }, "Could not update failed payment request");
          return undefined;
        });
        if (failedRequest?.rowCount) {
          response.status(502).json({ error: "Payment link creation failed; retry the same request", paymentRequestId });
        } else {
          next(error);
        }
      } else {
        next(error);
      }
    } finally {
      client.release();
    }
  },
);

app.post(
  "/admin/payment-links/:id/regenerate",
  adminLimiter,
  requireAdmin,
  async (request: Request, response: Response, next: NextFunction) => {
    const paymentRequestId = request.params.id;
    if (typeof paymentRequestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentRequestId)) {
      response.status(400).json({ error: "Invalid payment link ID" });
      return;
    }
    if (!squareConfigured()) {
      response.status(503).json({ error: "Square checkout and signed payment webhook are not fully configured" });
      return;
    }
    try {
      const result = await database.pool.query<{
        id: string;
        description: string;
        amount_cents: string;
        payment_kind: string;
        status: string;
        payment_url: string | null;
      }>(
        `SELECT p.id, q.description, p.amount_cents, p.payment_kind, p.status, p.payment_url
         FROM quote_payment_links p
         JOIN customer_quotes q ON q.id = p.quote_id
         WHERE p.id = $1`,
        [paymentRequestId],
      );
      const payment = result.rows[0];
      if (!payment) {
        response.status(404).json({ error: "Payment request not found" });
        return;
      }
      if (payment.payment_url && payment.status === "awaiting_payment") {
        response.json({ id: payment.id, status: payment.status, paymentUrl: payment.payment_url });
        return;
      }
      if (!["payment_link_failed", "payment_link_pending"].includes(payment.status)) {
        response.status(409).json({ error: "This payment request cannot be retried" });
        return;
      }
      const squareLink = await makeSquarePaymentLink({
        quoteId: payment.id,
        description: payment.description,
        amountCents: Number(payment.amount_cents),
      });
      await database.pool.query(
        `UPDATE quote_payment_links
         SET status = 'awaiting_payment',
             square_order_id = $2,
             square_payment_link_id = $3,
             payment_url = $4
         WHERE id = $1`,
        [payment.id, squareLink.orderId, squareLink.paymentLinkId, squareLink.paymentUrl],
      );
      response.json({ id: payment.id, status: "awaiting_payment", paymentUrl: squareLink.paymentUrl });
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/admin/payment-links/:id/send",
  adminLimiter,
  requireAdmin,
  async (request: Request, response: Response, next: NextFunction) => {
    const paymentRequestId = request.params.id;
    if (typeof paymentRequestId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(paymentRequestId)) {
      response.status(400).json({ error: "Invalid payment link ID" });
      return;
    }
    if (!mailer.enabled) {
      response.status(503).json({ error: "Email sending is disabled or SMTP is not configured" });
      return;
    }
    const client = await database.pool.connect();
    let claimed = false;
    let transactionOpen = false;
    try {
      await client.query("BEGIN");
      transactionOpen = true;
      const result = await client.query<{
        id: string;
        quote_id: string;
        customer_name: string;
        customer_email: string;
        description: string;
        total_amount_cents: string;
        paid_amount_cents: string;
        amount_cents: string;
        payment_kind: string;
        payment_url: string;
      }>(
        `SELECT p.id, p.quote_id, q.customer_name, q.customer_email, q.description,
                q.total_amount_cents, q.paid_amount_cents,
                p.amount_cents, p.payment_kind, p.payment_url
         FROM quote_payment_links p
         JOIN customer_quotes q ON q.id = p.quote_id
         WHERE p.id = $1 AND p.status = 'awaiting_payment'
           AND p.customer_email_status = 'not_sent'
         FOR UPDATE OF p`,
        [paymentRequestId],
      );
      const payment = result.rows[0];
      if (!payment) {
        await client.query("ROLLBACK");
        transactionOpen = false;
        response.status(404).json({ error: "Pending payment link not found or already emailed" });
        return;
      }
      await client.query(
        `UPDATE quote_payment_links SET customer_email_status = 'sending' WHERE id = $1`,
        [payment.id],
      );
      await client.query("COMMIT");
      transactionOpen = false;
      claimed = true;

      const dollars = (amount: string) => (Number(amount) / 100).toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
      });
      const amountDue = Number(payment.amount_cents);
      const balanceAfterPayment = Number(payment.total_amount_cents) -
        Number(payment.paid_amount_cents) - amountDue;
      const dueText = payment.payment_kind === "deposit"
        ? `Deposit due now: ${dollars(payment.amount_cents)}. Estimated remaining quote balance after this payment: ${dollars(String(balanceAfterPayment))}.`
        : `Payment due now: ${dollars(payment.amount_cents)}.`;
      await mailer.sendReply({
        to: payment.customer_email,
        subject: "Approved custom order quote from Presidential Xoticz",
        text: [
          `Hello ${payment.customer_name},`,
          "",
          "Your custom order quote has been approved.",
          "",
          `Order: ${payment.description}`,
          `Approved quote total: ${dollars(payment.total_amount_cents)}`,
          `Previously paid: ${dollars(payment.paid_amount_cents)}`,
          dueText,
          "",
          "Pay securely using Square:",
          payment.payment_url,
          "",
          "Your payment status updates after Square confirms the payment. Reply to this email if you have questions.",
          "",
          "Presidential Xoticz",
        ].join("\n"),
      });
      await client.query("BEGIN");
      transactionOpen = true;
      await client.query(
        `UPDATE quote_payment_links SET customer_email_status = 'sent' WHERE id = $1`,
        [payment.id],
      );
      await client.query(
        `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
         VALUES ('quote.payment_link_emailed', 'quote_payment_link', $1, '{"humanApproved":true}'::jsonb)
         ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
        [payment.id],
      );
      await client.query("COMMIT");
      transactionOpen = false;
      response.json({ status: "sent", id: payment.id });
    } catch (error) {
      if (transactionOpen) await client.query("ROLLBACK").catch(() => undefined);
      if (claimed) {
        await database.pool.query(
          `UPDATE quote_payment_links
           SET customer_email_status = 'send_uncertain'
           WHERE id = $1 AND customer_email_status = 'sending'`,
          [paymentRequestId],
        ).catch((updateError: unknown) => {
          logger.error({ err: updateError, paymentRequestId }, "Could not mark payment email result uncertain");
        });
      }
      next(error);
    } finally {
      client.release();
    }
  },
);

app.get("/admin/replies/pending", adminLimiter, requireAdmin, async (_request, response, next) => {
  try {
    const result = await database.pool.query(
      `SELECT d.id, d.recipient_email, d.subject AS draft_subject,
              d.body_text AS draft_body_text, d.created_at,
              i.sender_email, i.subject AS inbound_subject,
              i.body_text AS inbound_body_text
       FROM email_reply_drafts d
       JOIN inbound_emails i ON i.id = d.inbound_email_id
       WHERE d.status = 'pending_review'
       ORDER BY d.created_at ASC
       LIMIT 100`,
    );
    response.json({ replies: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post(
  "/admin/replies/:id/send",
  adminLimiter,
  requireAdmin,
  express.json({ limit: "12kb" }),
  async (request: Request, response: Response, next: NextFunction) => {
    const draftId = request.params.id;
    if (typeof draftId !== "string") {
      response.status(400).json({ error: "Invalid reply ID" });
      return;
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(draftId)) {
      response.status(400).json({ error: "Invalid reply ID" });
      return;
    }
    if (!mailer.enabled) {
      response.status(503).json({ error: "Email sending is disabled or SMTP is not configured" });
      return;
    }
    const approval = z.object({
      subject: z.string().min(1).max(500),
      bodyText: z.string().min(1).max(8_000),
    }).strict().safeParse(request.body);
    if (!approval.success) {
      response.status(400).json({ error: "Reviewed subject and bodyText are required" });
      return;
    }

    const client = await database.pool.connect();
    let locked = false;
    let transactionOpen = false;
    try {
      await client.query("BEGIN");
      transactionOpen = true;
      const result = await client.query<{
        id: string;
        recipient_email: string;
      }>(
        `SELECT id, recipient_email
         FROM email_reply_drafts
         WHERE id = $1 AND status = 'pending_review'
         FOR UPDATE`,
        [draftId],
      );
      const draft = result.rows[0];
      if (!draft) {
        await client.query("ROLLBACK");
        transactionOpen = false;
        response.status(404).json({ error: "Pending reply draft not found" });
        return;
      }

      await client.query(
        `UPDATE email_reply_drafts
         SET status = 'sending', subject = $2, body_text = $3
         WHERE id = $1`,
        [draft.id, approval.data.subject, approval.data.bodyText],
      );
      await client.query("COMMIT");
      transactionOpen = false;
      locked = true;

      const providerMessageId = await mailer.sendReply({
        to: draft.recipient_email,
        subject: approval.data.subject,
        text: approval.data.bodyText,
      });

      await client.query("BEGIN");
      transactionOpen = true;
      await client.query(
        `UPDATE email_reply_drafts SET status = 'sent', sent_at = now() WHERE id = $1`,
        [draft.id],
      );
      await client.query(
        `INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
        [
          "reply.sent",
          "email_reply_draft",
          draft.id,
          JSON.stringify({ providerMessageId, humanApproved: true }),
        ],
      );
      await client.query("COMMIT");
      transactionOpen = false;
      response.json({ status: "sent", id: draft.id });
    } catch (error) {
      if (transactionOpen) await client.query("ROLLBACK").catch(() => undefined);
      if (locked) {
        await database.pool.query(
          `WITH changed AS (
             UPDATE email_reply_drafts
             SET status = 'send_uncertain'
             WHERE id = $1 AND status = 'sending'
             RETURNING id
           )
           INSERT INTO audit_log (event_type, entity_type, entity_id, metadata)
           SELECT 'reply.send_uncertain', 'email_reply_draft', id, '{"humanApproved":true}'::jsonb
           FROM changed
           ON CONFLICT (event_type, entity_type, entity_id) DO NOTHING`,
          [draftId],
        ).catch((updateError: unknown) => {
          logger.error({ err: updateError, draftId }, "Could not mark email send outcome as uncertain");
        });
      }
      next(error);
    } finally {
      client.release();
    }
  },
);

const siteContentProposalLimiter = rateLimit({
  windowMs: 60_000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const siteContentAnthropic = config.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: config.ANTHROPIC_API_KEY })
  : null;
const siteContentRequestSchema = z.object({ prompt: z.string().trim().min(3).max(1000) });
const siteContentApplySchema = z.object({
  changes: z.array(siteTextChangeSchema).max(30).default([]),
  removeImageIds: z.array(z.string().uuid()).max(12).default([]),
}).refine((body) => body.changes.length > 0 || body.removeImageIds.length > 0);
const parseSiteImageForm = multer({
  storage: multer.memoryStorage(),
  limits: { fields: 3, fieldSize: 1024, files: 1, fileSize: maxSiteImageBytes, parts: 4 },
}).single("image");

app.get("/site-content", async (_request, response, next) => {
  try {
    response.setHeader("Cache-Control", "no-cache");
    response.json({
      overrides: await loadSiteTextOverrides(database.pool),
      images: await listSiteImages(database.pool),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/admin/site-content", adminLimiter, requireAdmin, async (_request, response, next) => {
  try {
    const overrides = await loadSiteTextOverrides(database.pool);
    response.json({
      aiAvailable: Boolean(siteContentAnthropic),
      images: await listSiteImages(database.pool),
      galleryLimit: maxGalleryImages,
      fields: siteTextFields.map((field) => ({
        key: field.key,
        group: field.group,
        label: field.label,
        maxLength: field.maxLength,
        value: overrides[field.key] ?? field.defaultValue,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.post(
  "/admin/site-content/propose",
  adminLimiter,
  requireAdmin,
  siteContentProposalLimiter,
  express.json({ limit: "4kb" }),
  async (request, response, next) => {
    const parsed = siteContentRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "Describe the change you want in a few words" });
      return;
    }
    if (!siteContentAnthropic) {
      response.status(503).json({ error: "Prompt editing is not turned on yet. Use the edit boxes below." });
      return;
    }
    try {
      const currentImages = await listSiteImages(database.pool);
      const proposal = await proposeSiteTextChanges({
        client: siteContentAnthropic,
        model: config.ANTHROPIC_MODEL,
        prompt: parsed.data.prompt,
        currentValues: await loadSiteTextOverrides(database.pool),
        images: currentImages,
      });
      const labels = new Map(siteTextFields.map((field) => [field.key, field]));
      const overrides = await loadSiteTextOverrides(database.pool);
      response.json({
        message: proposal.message,
        errors: proposal.errors,
        removals: currentImages.filter((image) => proposal.removeImageIds.includes(image.id)),
        changes: proposal.changes.map((change) => ({
          ...change,
          label: `${labels.get(change.key)?.group}: ${labels.get(change.key)?.label}`,
          before: overrides[change.key] ?? labels.get(change.key)?.defaultValue ?? "",
        })),
      });
    } catch (error) {
      logger.error({ err: error }, "Could not interpret site content request");
      response.status(502).json({ error: "The assistant could not answer right now. Try again or use the edit boxes." });
    }
  },
);

app.post(
  "/admin/site-content/apply",
  adminLimiter,
  requireAdmin,
  express.json({ limit: "32kb" }),
  async (request, response, next) => {
    const parsed = siteContentApplySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "No valid changes were provided" });
      return;
    }
    const { valid, errors } = validateSiteTextChanges(parsed.data.changes);
    if (errors.length || (!valid.length && !parsed.data.removeImageIds.length)) {
      response.status(422).json({ error: errors[0] ?? "No valid changes were provided", errors });
      return;
    }
    try {
      const removedImages = await removeSiteImages(database.pool, parsed.data.removeImageIds);
      if (!valid.length) {
        await writeAuditEvent(database.pool, {
          eventType: "site_images.removed",
          entityType: "site_image_batch",
          entityId: randomUUID(),
          metadata: { images: removedImages },
        });
        response.json({ applied: 0, removedImages });
        return;
      }
      const result = { ...(await applySiteTextChanges(database.pool, valid)), removedImages };
      await writeAuditEvent(database.pool, {
        eventType: "site_content.updated",
        entityType: "site_content_batch",
        entityId: result.batchId,
        metadata: { fields: result.applied },
      });
      response.json(result);
    } catch (error) {
      next(error);
    }
  },
);

app.post(
  "/admin/site-images",
  adminLimiter,
  requireAdmin,
  (request, response, next) => {
    parseSiteImageForm(request, response, (error: unknown) => {
      if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
        response.status(413).json({ error: "Photos must be 5 MB or smaller" });
        return;
      }
      next(error);
    });
  },
  async (request, response, next) => {
    const file = request.file;
    const slot = request.body?.slot === "hero" ? "hero" : request.body?.slot === "gallery" ? "gallery" : null;
    if (!file || !slot) {
      response.status(400).json({ error: "Choose a photo and where it should go" });
      return;
    }
    const type = detectImageType(file.buffer);
    if (!type) {
      response.status(422).json({ error: "Use a PNG, JPG, or WEBP photo" });
      return;
    }
    if (!orderStorageConfigured()) {
      response.status(503).json({ error: "Photo storage is not set up yet" });
      return;
    }
    const id = randomUUID();
    const objectKey = `site-images/${id}.${type.extension}`;
    try {
      await s3.send(new PutObjectCommand({
        Bucket: config.S3_BUCKET,
        Key: objectKey,
        Body: file.buffer,
        ContentType: type.contentType,
      }), { abortSignal: AbortSignal.timeout(60_000) });
      const added = await addSiteImage(database.pool, {
        id,
        slot,
        objectKey,
        contentType: type.contentType,
        alt: cleanAltText(request.body?.alt),
      });
      if (!added.ok) {
        await s3.send(new DeleteObjectCommand({ Bucket: config.S3_BUCKET, Key: objectKey }))
          .catch(() => undefined);
        response.status(409).json({ error: `The gallery already has ${maxGalleryImages} photos. Remove one first.` });
        return;
      }
      await writeAuditEvent(database.pool, {
        eventType: "site_images.added",
        entityType: "site_image",
        entityId: id,
        metadata: { slot },
      });
      response.status(201).json({ id, slot });
    } catch (error) {
      next(error);
    }
  },
);

app.post("/admin/site-images/:id/remove", adminLimiter, requireAdmin, async (request, response, next) => {
  const id = z.string().uuid().safeParse(request.params.id);
  if (!id.success) {
    response.status(400).json({ error: "Unknown photo" });
    return;
  }
  try {
    const removed = await removeSiteImages(database.pool, [id.data]);
    if (!removed) {
      response.status(404).json({ error: "That photo was already removed" });
      return;
    }
    await writeAuditEvent(database.pool, {
      eventType: "site_images.removed",
      entityType: "site_image",
      entityId: id.data,
    });
    response.json({ removed });
  } catch (error) {
    next(error);
  }
});

app.get("/site-images/:id", async (request, response, next) => {
  const id = z.string().uuid().safeParse(request.params.id);
  if (!id.success) {
    response.sendStatus(404);
    return;
  }
  try {
    const file = await getSiteImageFile(database.pool, id.data);
    if (!file) {
      response.sendStatus(404);
      return;
    }
    const object = await s3.send(new GetObjectCommand({ Bucket: config.S3_BUCKET, Key: file.objectKey }), {
      abortSignal: AbortSignal.timeout(20_000),
    });
    if (!object.Body) {
      response.sendStatus(404);
      return;
    }
    response.setHeader("Content-Type", file.contentType);
    response.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    response.setHeader("Cache-Control", "public, max-age=86400, immutable");
    response.send(Buffer.from(await object.Body.transformToByteArray()));
  } catch (error) {
    next(error);
  }
});

app.post("/admin/site-content/undo", adminLimiter, requireAdmin, async (_request, response, next) => {
  try {
    const result = await undoLastSiteTextChange(database.pool);
    if (!result) {
      response.status(404).json({ error: "There is nothing to undo" });
      return;
    }
    await writeAuditEvent(database.pool, {
      eventType: "site_content.undone",
      entityType: "site_content_batch",
      entityId: result.batchId,
      metadata: { fields: result.reverted },
    });
    response.json(result);
  } catch (error) {
    next(error);
  }
});

app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
  logger.error({ err: error }, "API request failed");
  if (response.headersSent) return;
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      response.status(413).json({ error: "Design files must be 10 MB or smaller" });
      return;
    }
    if (error.code === "LIMIT_UNEXPECTED_FILE" && _request.path === "/webhooks/inbound-email/sendgrid") {
      response.status(422).json({ error: "SendGrid attachments are not yet supported by this worker" });
      return;
    }
    response.status(400).json({ error: "Invalid multipart form submission" });
    return;
  }
  const isTooLarge =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === 413;
  const status = isTooLarge ? 413 : 500;
  response.status(status).json({ error: status === 413 ? "Payload too large" : "Internal server error" });
});

const server = app.listen(config.API_PORT, "0.0.0.0", () => {
  logger.info({ port: config.API_PORT }, "Webhook API listening");
});

const purgeExpiredWebsiteAnalytics = async () => {
  try {
    const result = await database.pool.query(
      "DELETE FROM website_analytics_events WHERE occurred_at < now() - ($1::int * interval '1 day')",
      [websiteAnalyticsRetentionDays],
    );
    if (result.rowCount) logger.info({ deletedEvents: result.rowCount }, "Expired website analytics events removed");
  } catch (error) {
    logger.error({ err: error }, "Could not remove expired website analytics events");
  }
};
void purgeExpiredWebsiteAnalytics();
const websiteAnalyticsRetentionTimer = setInterval(() => void purgeExpiredWebsiteAnalytics(), 24 * 60 * 60_000);
websiteAnalyticsRetentionTimer.unref();

const shutdown = async (signal: string) => {
  logger.info({ signal }, "Shutting down API");
  clearInterval(websiteAnalyticsRetentionTimer);
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }).catch((error: unknown) => {
    logger.error({ err: error }, "Could not close the HTTP server cleanly");
  });
  await stopOwnerEmailAlertPolling();
  await Promise.all([
    queue.close(),
    redis.quit(),
    database.close(),
    mailer.close(),
  ]);
  s3.destroy();
};

process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));
