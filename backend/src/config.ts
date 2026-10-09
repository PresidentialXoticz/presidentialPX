import "dotenv/config";
import { z } from "zod";

const booleanFromEnv = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

const configSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  API_CORS_ALLOWED_ORIGINS: z.string().optional().default(""),
  DATABASE_URL: z.string().min(1),
  BUSINESS_CONTEXT_DATABASE_URL: z.string().optional().default(""),
  REDIS_URL: z.string().min(1),
  INBOUND_WEBHOOK_SECRET: z.string().optional().default(""),
  MAILGUN_WEBHOOK_SIGNING_KEY: z.string().optional().default(""),
  POSTMARK_WEBHOOK_USER: z.string().optional().default(""),
  POSTMARK_WEBHOOK_PASSWORD: z.string().optional().default(""),
  SENDGRID_WEBHOOK_USER: z.string().optional().default(""),
  SENDGRID_WEBHOOK_PASSWORD: z.string().optional().default(""),
  MS365_TENANT_ID: z.string().optional().default(""),
  MS365_CLIENT_ID: z.string().optional().default(""),
  MS365_CLIENT_SECRET: z.string().optional().default(""),
  MS365_INBOX_ADDRESS: z.string().email().optional().default(""),
  SQUARE_ENVIRONMENT: z.enum(["sandbox", "production"]).default("sandbox"),
  SQUARE_ACCESS_TOKEN: z.string().optional().default(""),
  SQUARE_LOCATION_ID: z.string().optional().default(""),
  SQUARE_MERCHANT_ID: z.string().optional().default(""),
  SQUARE_API_VERSION: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).default("2025-10-16"),
  SQUARE_WEBHOOK_SIGNATURE_KEY: z.string().optional().default(""),
  SQUARE_WEBHOOK_NOTIFICATION_URL: z.string().url().optional().default(""),
  SQUARE_CHECKOUT_REDIRECT_URL: z.string().url().optional().default(""),
  ADMIN_API_TOKEN: z.string().optional().default(""),
  ANTHROPIC_API_KEY: z.string().optional().default(""),
  ANTHROPIC_MODEL: z.string().min(1).default("claude-haiku-4-5-20251001"),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: booleanFromEnv,
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASSWORD: z.string().optional().default(""),
  GMAIL_CLIENT_ID: z.string().optional().default(""),
  GMAIL_CLIENT_SECRET: z.string().optional().default(""),
  GMAIL_REFRESH_TOKEN: z.string().optional().default(""),
  GMAIL_INBOX_REFRESH_TOKEN: z.string().optional().default(""),
  GMAIL_INBOX_ADDRESS: z.string().email().optional().default(""),
  MAIL_FROM: z.string().optional().default(""),
  EMAIL_SENDING_ENABLED: booleanFromEnv,
  OWNER_ALERT_EMAIL: z.union([z.literal(""), z.string().trim().email()]).optional().default(""),
  S3_BUCKET: z.string().optional().default(""),
  S3_REGION: z.string().optional().default(""),
  S3_ENDPOINT: z.string().optional().default(""),
  S3_ACCESS_KEY_ID: z.string().optional().default(""),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(""),
  S3_FORCE_PATH_STYLE: booleanFromEnv,
}).superRefine((config, context) => {
  const microsoft365Settings = [
    config.MS365_TENANT_ID,
    config.MS365_CLIENT_ID,
    config.MS365_CLIENT_SECRET,
    config.MS365_INBOX_ADDRESS,
  ];
  if (microsoft365Settings.some(Boolean) && microsoft365Settings.some((value) => !value)) {
    context.addIssue({
      code: "custom",
      message: "MS365_TENANT_ID, MS365_CLIENT_ID, MS365_CLIENT_SECRET, and MS365_INBOX_ADDRESS must be configured together",
      path: ["MS365_TENANT_ID"],
    });
  }
  const gmailSettings = [config.GMAIL_CLIENT_ID, config.GMAIL_CLIENT_SECRET, config.GMAIL_REFRESH_TOKEN];
  if (config.GMAIL_REFRESH_TOKEN && gmailSettings.some((value) => !value)) {
    context.addIssue({
      code: "custom",
      message: "GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GMAIL_REFRESH_TOKEN must be configured together",
      path: ["GMAIL_CLIENT_ID"],
    });
  }
  const gmailInboxSettings = [
    config.GMAIL_CLIENT_ID,
    config.GMAIL_CLIENT_SECRET,
    config.GMAIL_INBOX_REFRESH_TOKEN,
    config.GMAIL_INBOX_ADDRESS,
  ];
  if (
    (config.GMAIL_INBOX_REFRESH_TOKEN || config.GMAIL_INBOX_ADDRESS) &&
    gmailInboxSettings.some((value) => !value)
  ) {
    context.addIssue({
      code: "custom",
      message: "GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_INBOX_REFRESH_TOKEN, and GMAIL_INBOX_ADDRESS must be configured together for Gmail inbox polling",
      path: ["GMAIL_INBOX_REFRESH_TOKEN"],
    });
  }
  const gmailConfigured = gmailSettings.every(Boolean);
  if (
    config.EMAIL_SENDING_ENABLED &&
    (!config.MAIL_FROM ||
      (!gmailConfigured && (!config.SMTP_HOST || !config.SMTP_USER || !config.SMTP_PASSWORD)))
  ) {
    context.addIssue({
      code: "custom",
      message: "MAIL_FROM and either the GMAIL_* settings or SMTP_HOST, SMTP_USER, and SMTP_PASSWORD are required when email sending is enabled",
      path: ["EMAIL_SENDING_ENABLED"],
    });
  }
  if (
    config.SQUARE_WEBHOOK_NOTIFICATION_URL &&
    !config.SQUARE_WEBHOOK_NOTIFICATION_URL.startsWith("https://")
  ) {
    context.addIssue({
      code: "custom",
      message: "The Square webhook notification URL must use HTTPS",
      path: ["SQUARE_WEBHOOK_NOTIFICATION_URL"],
    });
  }
  if (Boolean(config.S3_ACCESS_KEY_ID) !== Boolean(config.S3_SECRET_ACCESS_KEY)) {
    context.addIssue({
      code: "custom",
      message: "S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set together",
      path: ["S3_ACCESS_KEY_ID"],
    });
  }
  if (config.S3_ENDPOINT && !z.string().url().safeParse(config.S3_ENDPOINT).success) {
    context.addIssue({
      code: "custom",
      message: "S3_ENDPOINT must be an absolute URL",
      path: ["S3_ENDPOINT"],
    });
  }
  if (config.NODE_ENV === "production" && config.S3_ENDPOINT.startsWith("http://")) {
    context.addIssue({
      code: "custom",
      message: "S3_ENDPOINT must use HTTPS in production",
      path: ["S3_ENDPOINT"],
    });
  }
  const origins = config.API_CORS_ALLOWED_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean);
  for (const origin of origins) {
    let parsedOrigin: URL | undefined;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      parsedOrigin = undefined;
    }
    if (
      !parsedOrigin ||
      parsedOrigin.origin !== origin ||
      (config.NODE_ENV === "production" && parsedOrigin.protocol !== "https:")
    ) {
      context.addIssue({
        code: "custom",
        message: "API_CORS_ALLOWED_ORIGINS must contain exact origins; production origins must use HTTPS",
        path: ["API_CORS_ALLOWED_ORIGINS"],
      });
    }
  }
});

export type AppConfig = z.infer<typeof configSchema>;

export const isMicrosoft365Configured = (
  config: Pick<AppConfig, "MS365_TENANT_ID" | "MS365_CLIENT_ID" | "MS365_CLIENT_SECRET" | "MS365_INBOX_ADDRESS">,
): boolean => Boolean(
  config.MS365_TENANT_ID &&
  config.MS365_CLIENT_ID &&
  config.MS365_CLIENT_SECRET &&
  config.MS365_INBOX_ADDRESS,
);

export const isGmailInboxConfigured = (
  config: Pick<AppConfig, "GMAIL_CLIENT_ID" | "GMAIL_CLIENT_SECRET" | "GMAIL_INBOX_REFRESH_TOKEN" | "GMAIL_INBOX_ADDRESS">,
): boolean => Boolean(
  config.GMAIL_CLIENT_ID &&
  config.GMAIL_CLIENT_SECRET &&
  config.GMAIL_INBOX_REFRESH_TOKEN &&
  config.GMAIL_INBOX_ADDRESS,
);

export const assertApiSecrets = (
  config: Pick<AppConfig, "INBOUND_WEBHOOK_SECRET" | "ADMIN_API_TOKEN">,
): void => {
  if (config.INBOUND_WEBHOOK_SECRET.length < 32) {
    throw new Error("INBOUND_WEBHOOK_SECRET must contain at least 32 characters before starting the API");
  }
  if (config.ADMIN_API_TOKEN.length < 32) {
    throw new Error("ADMIN_API_TOKEN must contain at least 32 characters before starting the API");
  }
};

export const getConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig =>
  configSchema.parse({
    ...env,
    API_PORT: env.PORT ?? env.API_PORT ?? 3001,
  });
