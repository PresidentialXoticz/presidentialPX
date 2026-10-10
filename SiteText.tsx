import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { siteTextDefaults, type SiteTextKey } from "./siteTextDefaults";

const SiteTextContext = createContext<Partial<Record<string, string>>>({});

export function SiteTextProvider({ backendUrl, children }: { backendUrl: string; children: ReactNode }) {
  const [overrides, setOverrides] = useState<Partial<Record<string, string>>>({});

  useEffect(() => {
    if (!backendUrl) return;
    const controller = new AbortController();
    fetch(`${backendUrl}/site-content`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { overrides?: Record<string, string> } | null) => {
        if (body?.overrides) setOverrides(body.overrides);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [backendUrl]);

  const value = useMemo(() => overrides, [overrides]);
  return <SiteTextContext.Provider value={value}>{children}</SiteTextContext.Provider>;
}

export function useSiteText(): (key: SiteTextKey) => string {
  const overrides = useContext(SiteTextContext);
  return (key) => overrides[key] ?? siteTextDefaults[key];
}
