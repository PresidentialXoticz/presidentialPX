export type AnalyticsConsent = "accepted" | "declined" | "unknown";
export type AnalyticsPage = "home" | "services" | "about" | "creed" | "order" | "feedback";
export type AnalyticsEventType = "page_view" | "navigation" | "cta_click" | "form_start" | "inquiry_submit";
export type AnalyticsAction =
  | "top"
  | "benefits"
  | "collection"
  | "closing"
  | "services"
  | "about"
  | "creed"
  | "order"
  | "hero_order"
  | "services_order"
  | "form"
  | "feedback";

const consentKey = "px-website-analytics-consent";
const sessionKey = "px-website-analytics-session";

export const readAnalyticsConsent = (): AnalyticsConsent => {
  if (typeof window === "undefined") return "unknown";
  try {
    const stored = window.localStorage.getItem(consentKey);
    return stored === "accepted" || stored === "declined" ? stored : "unknown";
  } catch (error) {
    console.warn("Could not read website analytics preference.", error);
    return "unknown";
  }
};

export const writeAnalyticsConsent = (consent: Exclude<AnalyticsConsent, "unknown">) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(consentKey, consent);
    if (consent === "declined") window.sessionStorage.removeItem(sessionKey);
  } catch (error) {
    console.warn("Could not save website analytics preference.", error);
  }
};

const getSessionId = () => {
  const existing = window.sessionStorage.getItem(sessionKey);
  if (existing) return existing;
  const created = window.crypto.randomUUID();
  window.sessionStorage.setItem(sessionKey, created);
  return created;
};

const getReferrerHost = () => {
  if (!document.referrer) return null;
  try {
    const referrer = new URL(document.referrer);
    return referrer.origin === window.location.origin ? null : referrer.hostname.slice(0, 253);
  } catch {
    return null;
  }
};

export const trackWebsiteEvent = ({
  backendUrl,
  eventType,
  page,
  action,
}: {
  backendUrl: string;
  eventType: AnalyticsEventType;
  page: AnalyticsPage;
  action?: AnalyticsAction;
}) => {
  if (typeof window === "undefined" || !backendUrl || readAnalyticsConsent() !== "accepted") return;

  try {
    const body = {
      eventId: window.crypto.randomUUID(),
      sessionId: getSessionId(),
      eventType,
      page,
      ...(action ? { action } : {}),
      referrerHost: getReferrerHost(),
    };
    void fetch(`${backendUrl}/public/analytics/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      keepalive: true,
    }).then((response) => {
      if (!response.ok) console.warn("Website analytics event was not accepted.", response.status);
    }).catch((error: unknown) => {
      console.warn("Website analytics is temporarily unavailable.", error);
    });
  } catch (error) {
    console.warn("Could not record website analytics event.", error);
  }
};
