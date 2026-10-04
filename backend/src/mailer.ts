import nodemailer from "nodemailer";
import type { AppConfig } from "./config.js";

export const createMailer = (config: AppConfig) => {
  const enabled =
    config.EMAIL_SENDING_ENABLED &&
    Boolean(config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASSWORD && config.MAIL_FROM);

  const transport = enabled
    ? nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORT,
        secure: config.SMTP_SECURE,
        auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
      })
    : null;

  return {
    get enabled(): boolean {
      return transport !== null;
    },
    async sendReply({
      to,
      subject,
      text,
    }: {
      to: string;
      subject: string;
      text: string;
    }): Promise<string> {
      if (!transport) throw new Error("SMTP sending is not enabled or configured");
      const result = await transport.sendMail({
        from: config.MAIL_FROM,
        to,
        subject,
        text,
      });
      return result.messageId;
    },
    async close(): Promise<void> {
      transport?.close();
    },
  };
};

export type Mailer = ReturnType<typeof createMailer>;
