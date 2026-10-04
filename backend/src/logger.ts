import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.x-webhook-signature",
      "email.body_text",
      "email.sender_email",
      "email.recipient_email",
    ],
    censor: "[REDACTED]",
  },
});
