import nodemailer from "nodemailer";
import type { EmailAttachment } from "./mailer.js";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export type GmailCredentials = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

export type GmailMessage = {
  from: string;
  to: string;
  subject: string;
  text: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

export const createGmailSender = (credentials: GmailCredentials, fetchImpl: typeof fetch = fetch) => {
  const composer = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "windows" });
  let cachedToken: { value: string; expiresAt: number } | null = null;

  const getAccessToken = async (): Promise<string> => {
    if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
    const response = await fetchImpl(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        refresh_token: credentials.refreshToken,
        grant_type: "refresh_token",
      }),
    });
    if (!response.ok) throw new Error(`Gmail token refresh failed with status ${response.status}`);
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new Error("Gmail token refresh returned no access token");
    cachedToken = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
    return body.access_token;
  };

  return {
    async send(message: GmailMessage): Promise<string> {
      const composed = await composer.sendMail(message);
      const raw = (composed.message as Buffer).toString("base64url");
      const response = await fetchImpl(SEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await getAccessToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ raw }),
      });
      if (!response.ok) throw new Error(`Gmail send failed with status ${response.status}`);
      const body = (await response.json()) as { id?: string };
      return body.id ?? composed.messageId;
    },
  };
};
