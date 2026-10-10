import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { siteTextDefaults, type SiteTextKey } from "./siteTextDefaults";

export type SiteImage = { id: string; slot: "hero" | "gallery"; alt: string };

type SiteContent = {
  overrides: Partial<Record<string, string>>;
  images: SiteImage[];
  backendUrl: string;
};

const SiteTextContext = createContext<SiteContent>({ overrides: {}, images: [], backendUrl: "" });

// The owner's admin page shows the site in a frame at #preview and sends unpublished edits to it.
const isPreviewFrame = () =>
  typeof window !== "undefined" && window.location.hash === "#preview" && window.parent !== window;

export function SiteTextProvider({ backendUrl, children }: { backendUrl: string; children: ReactNode }) {
  const [published, setPublished] = useState<Partial<Record<string, string>>>({});
  const [preview, setPreview] = useState<Partial<Record<string, string>>>({});
  const [images, setImages] = useState<SiteImage[]>([]);

  useEffect(() => {
    if (!backendUrl) return;
    const controller = new AbortController();
    fetch(`${backendUrl}/site-content`, { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { overrides?: Record<string, string>; images?: SiteImage[] } | null) => {
        if (body?.overrides) setPublished(body.overrides);
        if (body?.images) setImages(body.images);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [backendUrl]);

  useEffect(() => {
    if (!isPreviewFrame()) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; overrides?: Record<string, unknown> } | null;
      if (event.origin !== window.location.origin || data?.type !== "px-site-preview" || !data.overrides) return;
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(data.overrides)) {
        if (typeof value === "string") next[key] = value;
      }
      setPreview(next);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "px-site-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const value = useMemo(
    () => ({ overrides: { ...published, ...preview }, images, backendUrl }),
    [published, preview, images, backendUrl],
  );
  return <SiteTextContext.Provider value={value}>{children}</SiteTextContext.Provider>;
}

export function useSiteText(): (key: SiteTextKey) => string {
  const { overrides } = useContext(SiteTextContext);
  return (key) => overrides[key] ?? siteTextDefaults[key];
}

export function useSiteImages() {
  const { images, backendUrl } = useContext(SiteTextContext);
  const urlFor = (image: SiteImage) => `${backendUrl}/site-images/${image.id}`;
  return {
    hero: images.find((image) => image.slot === "hero"),
    gallery: images.filter((image) => image.slot === "gallery"),
    urlFor,
  };
}
