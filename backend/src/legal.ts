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
<p>Last updated: December 19, 2026</p>
<p>Presidential Xoticz, LLC ("we") operates the Presidential Xoticz website and related order and email tools.</p>
<h2>Information you provide</h2>
<p>When you submit an order inquiry, we process the name, email address, optional phone number, order details, notes, and design file you provide so we can respond to your request and fulfill an order. Do not include payment credentials, passwords, government identification, or unrelated sensitive information in a request or upload.</p>
<h2>Customer feedback</h2>
<p>When you complete our feedback form, we process your order number, what you purchased, your ratings and fit answer, your comments, whether you would shop again, your name and email address, and, if you choose to give them, your phone number and your answers to two optional checkboxes: early-access emails about future drops, and permission to share your comments with your first name only. We use this to improve our products and service, and an alert with your response is emailed to our business inbox. We share your comments publicly only if you tick that permission box.</p>
<h2>Optional website analytics</h2>
<p>Optional first-party analytics run only if you choose “Accept analytics.” If accepted, we record page views, navigation and call-to-action selections, order-form starts, confirmed inquiry submissions, a temporary random browser-session identifier, and the referring website domain. Analytics event records do not contain your name, email address, phone number, form text, uploaded files, full page URLs, or IP address. Analytics events are automatically deleted after 90 days. You can decline or withdraw consent at any time using “Privacy choices” in the website footer. Declining analytics does not prevent you from using the website or submitting an order inquiry.</p>
<h2>Email and service providers</h2>
<p>If inbox processing is enabled, we access business email messages to classify and prepare reply drafts for human review; replies are not sent automatically. When AI drafting is enabled, the incoming sender, subject, and message text are sent to Anthropic to prepare a draft. We may use hosting, database, private file-storage, email-delivery, AI, and payment providers to operate the services. Payment processing is handled by Square only when the owner creates a payment request. We do not sell personal information or use it for targeted advertising.</p>
<p>For business email integrations, Google API data is used only for the enabled email functions and handled in accordance with the Google API Services User Data Policy, including its Limited Use requirements. Gmail inbox access, when enabled, is read-only; sending replies requires a separate explicit human action.</p>
<h2>Retention and deletion</h2>
<p>Website analytics events are kept for no more than 90 days. Customer inquiries, feedback responses and uploaded design files are retained as needed to handle requests, fulfill orders, and maintain business records. To ask a question or request access or deletion, email info@presidentialxoticz.com.</p>
<h2>Contact</h2>
<p>Presidential Xoticz, LLC, 1501 El Camino Avenue, Ste. #201, Sacramento, California 95815 - info@presidentialxoticz.com - 916-202-6916</p>`,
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
