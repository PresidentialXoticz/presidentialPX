import "dotenv/config";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const clientId = process.env.GMAIL_CLIENT_ID ?? "";
const clientSecret = process.env.GMAIL_CLIENT_SECRET ?? "";
const inboxAddress = process.argv[2]?.trim() || process.env.GMAIL_INBOX_ADDRESS?.trim() || "";
if (!clientId || !clientSecret) {
  console.error("Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in backend/.env first.");
  process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inboxAddress)) {
  console.error("Provide the inbox address as an argument or set GMAIL_INBOX_ADDRESS in backend/.env.");
  process.exit(1);
}

const writeEnvSetting = (contents: string, name: string, value: string): string => {
  const setting = new RegExp(`^${name}=.*$`, "m");
  const line = `${name}=${value}`;
  return setting.test(contents)
    ? contents.replace(setting, line)
    : `${contents}${contents.endsWith("\n") ? "" : "\n"}${line}\n`;
};

const saveInboxCredentials = async (refreshToken: string): Promise<void> => {
  const envPath = resolve(process.cwd(), ".env");
  let contents = await readFile(envPath, "utf8");
  contents = writeEnvSetting(contents, "GMAIL_INBOX_ADDRESS", inboxAddress);
  contents = writeEnvSetting(contents, "GMAIL_INBOX_REFRESH_TOKEN", refreshToken);
  contents = writeEnvSetting(contents, "OWNER_ALERT_EMAIL", inboxAddress);
  await writeFile(envPath, contents, "utf8");
};

const state = randomBytes(16).toString("hex");
const server = createServer();

server.listen(0, "127.0.0.1", () => {
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not start loopback server");
  const redirectUri = `http://127.0.0.1:${address.port}`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/gmail.readonly",
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  console.log("\nOpen this URL and sign in as the inbox the agent should monitor:\n");
  console.log(authUrl.toString());

  server.on("request", async (request, response) => {
    const url = new URL(request.url ?? "/", redirectUri);
    const code = url.searchParams.get("code");
    if (!code || url.searchParams.get("state") !== state) {
      response.writeHead(400).end("Invalid request");
      return;
    }
    try {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code",
        }),
      });
      const tokens = await tokenResponse.json() as { refresh_token?: string; error?: string };
      if (!tokenResponse.ok || !tokens.refresh_token) {
        response.writeHead(502, { "Content-Type": "text/plain" })
          .end("Google authorization failed. Check the terminal output.");
        console.error(`No refresh token returned (${tokens.error ?? "unknown error"}).`);
      } else {
        await saveInboxCredentials(tokens.refresh_token);
        response.writeHead(200, { "Content-Type": "text/plain" })
          .end("Authorization complete. Credentials were saved to backend/.env without printing the token. You can close this tab.");
        console.log(`Read-only Gmail authorization and owner-alert recipient saved locally for ${inboxAddress}.`);
      }
    } catch (error) {
      response.writeHead(502, { "Content-Type": "text/plain" })
        .end("Google authorization failed. Check the terminal output.");
      console.error("Could not exchange Gmail inbox authorization code:", error);
    } finally {
      server.close();
    }
  });
});
