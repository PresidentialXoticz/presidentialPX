import nodemailer from "nodemailer";
import type { AppConfig } from "./config.js";
import { createGmailSender } from "./gmail.js";

export type EmailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
};

export const createMailer = (config: AppConfig) => {
  const gmailConfigured = Boolean(
    config.GMAIL_CLIENT_ID && config.GMAIL_CLIENT_SECRET && config.GMAIL_REFRESH_TOKEN,
  );
  const smtpConfigured = Boolean(config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASSWORD);
  const enabled = config.EMAIL_SENDING_ENABLED && Boolean(config.MAIL_FROM) && (gmailConfigured || smtpConfigured);

  const gmail = enabled && gmailConfigured
    ? createGmailSender({
        clientId: config.GMAIL_CLIENT_ID,
        clientSecret: config.GMAIL_CLIENT_SECRET,
        refreshToken: config.GMAIL_REFRESH_TOKEN,
      })
    : null;

  const transport = enabled && !gmailConfigured
    ? nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORT,
        secure: config.SMTP_SECURE,
        auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
      })
    : null;

  const deliver = async (message: {
    to: string;
    subject: string;
    text: string;
    attachments?: EmailAttachment[];
  }): Promise<string> => {
    const full = { from: config.MAIL_FROM, ...message };
    if (gmail) return gmail.send(full);
    if (!transport) throw new Error("Email sending is not enabled or configured");
    const result = await transport.sendMail(full);
    return result.messageId;
  };

  return {
    get enabled(): boolean {
      return enabled;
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
      return deliver({ to, subject, text });
    },
    get ownerAlertsEnabled(): boolean {
      return enabled && Boolean(config.OWNER_ALERT_EMAIL);
    },
    get ownerAlertEmail(): string | null {
      return enabled && config.OWNER_ALERT_EMAIL ? config.OWNER_ALERT_EMAIL : null;
    },
    async sendOwnerAlert({
      to,
      subject,
      text,
      attachments,
    }: {
      to?: string;
      subject: string;
      text: string;
      attachments?: EmailAttachment[];
    }): Promise<void> {
      const recipient = to ?? config.OWNER_ALERT_EMAIL;
      if (!enabled || !recipient) throw new Error("Owner email alerts are not enabled or configured");
      await deliver({
        to: recipient,
        subject: subject.replace(/[\r\n]+/g, " ").slice(0, 200),
        text,
        attachments,
      });
    },
    async close(): Promise<void> {
      transport?.close();
    },
  };
};

export type Mailer = ReturnType<typeof createMailer>;
