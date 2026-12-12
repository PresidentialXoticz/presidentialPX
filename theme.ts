// Presidential Xoticz website theme.
// Source of truth: Brand Bible, "Website design standard (decided Dec 12, 2026)".
// Every page should take its colors, fonts and button styles from here, never
// from hard-coded values, so the whole site stays uniform.
import { Platform } from "react-native";

export const colors = {
  onyx: "#0B0B0B", // page background
  onyxRaised: "#151515", // cards and panels on Onyx
  ivory: "#F2EDE3", // main text on Onyx
  ivoryMuted: "#CFC8BA", // secondary text on Onyx
  mute: "#B5AFA3", // hints and optional labels on Onyx
  line: "#3A342A", // borders and dividers on Onyx
  field: "#1C1B19", // text field fill on Onyx
  brass: "#B89A5E", // quiet accents
  gold: "#E8B92F", // headings accents, stars, focus outlines
  goldLight: "#FFE48A",
  goldShadow: "#A7781A",
  bronze: "#8C6519", // small gold text on light backgrounds (contrast)
  error: "#E07A6B", // muted red, errors only (readable on Onyx)
} as const;

// Top-to-bottom gold gradient for primary buttons and the wordmark.
export const goldGradient = [colors.goldLight, colors.gold, colors.goldShadow] as const;

const webSerif = '"Noto Serif SC", "Noto Serif CJK SC", Georgia, serif';
const webBody = "Lora, Georgia, serif";

export const fonts = {
  // Headings and the wordmark: Noto Serif SC Bold.
  heading: Platform.select({ web: webSerif, default: "Georgia" }) as string,
  // Body, labels, buttons and fields: Lora.
  body: Platform.select({ web: webBody, default: "Georgia" }) as string,
} as const;

// Type scale. Body text is never below 16px and nothing is below 13px.
export const type = {
  small: 14,
  body: 17,
  field: 16,
  label: 17,
  section: 22,
  title: 46,
  titleCompact: 34,
} as const;

export const radius = { field: 8, card: 14, pill: 999 } as const;

const fontsHref =
  "https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,500;0,600;1,500&family=Noto+Serif+SC:wght@700&display=swap";

// Loads the brand web fonts once. Safe to call from any page.
export const loadBrandFonts = () => {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  if (document.getElementById("px-brand-fonts")) return;
  for (const origin of ["https://fonts.googleapis.com", "https://fonts.gstatic.com"]) {
    const preconnect = document.createElement("link");
    preconnect.rel = "preconnect";
    preconnect.href = origin;
    if (origin.includes("gstatic")) preconnect.crossOrigin = "anonymous";
    document.head.appendChild(preconnect);
  }
  const stylesheet = document.createElement("link");
  stylesheet.id = "px-brand-fonts";
  stylesheet.rel = "stylesheet";
  stylesheet.href = fontsHref;
  document.head.appendChild(stylesheet);
};
