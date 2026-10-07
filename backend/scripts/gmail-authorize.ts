// One-time helper: signs in as the sending mailbox and prints a refresh token.
// Usage (from backend/): npx tsx scripts/gmail-authorize.ts
// Requires GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in .env (a "Desktop app" OAuth client).
import "dotenv/config";
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";

const clientId = process.env.GMAIL_CLIENT_ID ?? "";
const clientSecret = process.env.GMAIL_CLIENT_SECRET ?? "";
if (!clientId || !clientSecret) {
  console.error("Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET in backend/.env first.");
  process.exit(1);
}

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
    scope: "https://www.googleapis.com/auth/gmail.send",
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  console.log("\nOpen this URL and sign in as the mailbox that should send email:\n");
  console.log(authUrl.toString());

  server.on("request", async (request, response) => {
    const url = new URL(request.url ?? "/", redirectUri);
    const code = url.searchParams.get("code");
    if (!code || url.searchParams.get("state") !== state) {
      response.writeHead(400).end("Invalid request");
      return;
    }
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
    const tokens = (await tokenResponse.json()) as { refresh_token?: string; error?: string };
    response.writeHead(200, { "Content-Type": "text/plain" }).end("Done. You can close this tab and return to the terminal.");
    if (tokens.refresh_token) {
      console.log("\nAdd this to backend/.env (keep it secret):\n");
      console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}\n`);
    } else {
      console.error(`No refresh token returned (${tokens.error ?? "unknown error"}).`);
    }
    server.close();
  });
});
