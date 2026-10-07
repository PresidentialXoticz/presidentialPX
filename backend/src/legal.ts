import type { Express } from "express";

const page = (title: string, body: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} - Presidential Xoticz, LLC</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 16px;line-height:1.6;color:#111}</style>
</head><body>${body}</body></html>`;

const home = page(
  "Presidential Xoticz Mail",
  `<h1>Presidential Xoticz Mail</h1>
<p>Presidential Xoticz, LLC is a Sacramento, California custom apparel and printing business. This service sends order-inquiry notifications and replies for the business.</p>
<p>Website: <a href="https://presidentialxoticz.com">presidentialxoticz.com</a></p>
<p><a href="/privacy">Privacy Policy</a></p>`,
);

const privacy = page(
  "Privacy Policy",
  `<h1>Privacy Policy</h1>
<p>Last updated: October 2026</p>
<p>Presidential Xoticz, LLC ("we") operates an internal email tool, "Presidential Xoticz Mail", that uses the Gmail API to send email from the business mailbox presidentialxoticz@gmail.com.</p>
<h2>What access we request</h2>
<p>The app requests only the <code>gmail.send</code> permission, which lets it send email on behalf of the business account. It cannot read, search, or delete any mail.</p>
<h2>Information we handle</h2>
<p>When a customer submits an order inquiry on our website, we store the name, email, phone number, order details, and uploaded design file they provide, and use them only to respond to the inquiry and fulfill the order. Emails sent through the app contain only that order-related content.</p>
<h2>Sharing</h2>
<p>We do not sell or share customer information with third parties, and we do not use Google user data for advertising. Our use of information received from Google APIs adheres to the Google API Services User Data Policy, including the Limited Use requirements.</p>
<h2>Retention and deletion</h2>
<p>Customer inquiries are kept as long as needed to handle the order and for business records. To request deletion, email presidentialxoticz@gmail.com.</p>
<h2>Contact</h2>
<p>Presidential Xoticz, LLC, Sacramento, California - presidentialxoticz@gmail.com</p>`,
);

const terms = page(
  "Terms of Service",
  `<h1>Terms of Service</h1>
<p>Last updated: October 2026</p>
<p>"Presidential Xoticz Mail" is an internal email tool operated by Presidential Xoticz, LLC, Sacramento, California. It is used only to send order-inquiry notifications and replies from the business mailbox presidentialxoticz@gmail.com.</p>
<h2>Use of the service</h2>
<p>The tool is not offered to the general public and is provided as-is, without warranties. We may change or stop it at any time.</p>
<h2>Customer information</h2>
<p>Information you submit through our website is handled as described in our <a href="/privacy">Privacy Policy</a>.</p>
<h2>Contact</h2>
<p>presidentialxoticz@gmail.com</p>`,
);

export const registerLegalPages = (app: Express) => {
  app.get("/terms", (_request, response) => {
    response.type("html").send(terms);
  });
  app.get("/", (_request, response) => {
    response.type("html").send(home);
  });
  app.get("/privacy", (_request, response) => {
    response.type("html").send(privacy);
  });
};
