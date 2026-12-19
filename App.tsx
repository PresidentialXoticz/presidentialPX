import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import AboutPage from "./AboutPage";
import OrderPage from "./OrderPage";
import CreedPage from "./CreedPage";
import FeedbackPage from "./FeedbackPage";
import AdminPage from "./AdminPage";
import { SiteTextProvider, useSiteImages, useSiteText } from "./SiteText";
import HomepageSections, { type HomepageSectionRefs } from "./HomepageSections";
import PrivacyChoicesPrompt from "./PrivacyChoicesPrompt";
import { colors, fonts, loadBrandFonts, radius } from "./theme";
import { readAnalyticsConsent, trackWebsiteEvent, writeAnalyticsConsent, type AnalyticsAction } from "./webAnalytics";
import { useEffect, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  Image,
  Linking,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { colors, fonts, radius } from "./theme";

type SectionName = "top" | "benefits" | "collection" | "closing" | "services" | "about" | "creed" | "order" | "feedback";

const pageTitle = "Custom Clothing & Printing Services | Presidential Xoticz";
const pageDescription =
  "Explore custom apparel and DTF printing for shirts, hoodies, drinkware, and bulk orders. Inclusive fit, durable prints, and custom designs for everyone.";

const navigationItems: { label: string; section: SectionName }[] = [
  { label: "Why shop with us", section: "benefits" },
  { label: "Your style", section: "closing" },
  { label: "Services", section: "services" },
  { label: "About", section: "about" },
  { label: "Customer Creed", section: "creed" },
  { label: "Order", section: "order" },
  { label: "Feedback", section: "feedback" },
];

export default function App() {
  const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL ?? "";
  const isAdmin = typeof window !== "undefined" && window.location.hash === "#admin";
  if (isAdmin) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#0B0B0B" }}>
        <ScrollView>
          <AdminPage backendUrl={backendUrl} />
        </ScrollView>
      </SafeAreaView>
    );
  }
  return (
    <SiteTextProvider backendUrl={backendUrl}>
      <Storefront />
    </SiteTextProvider>
  );
}

function Storefront() {
  const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL ?? "";
  const t = useSiteText();
  const { hero: heroImage, urlFor: siteImageUrl } = useSiteImages();
  const safeArea = useRef<ComponentRef<typeof SafeAreaView>>(null);
  const scrollView = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionRefs = useRef<HomepageSectionRefs>({});
  const scrollOffset = useRef(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activePage, setActivePage] = useState<"home" | "services" | "about" | "creed" | "order" | "feedback">(
    () => (typeof window !== "undefined" && window.location.hash === "#feedback" ? "feedback" : "home"),
  );
  const [analyticsConsent, setAnalyticsConsent] = useState<"accepted" | "declined" | "unknown">("unknown");
  const [privacyChoicesOpen, setPrivacyChoicesOpen] = useState(false);
  useEffect(loadBrandFonts, []);
  const { width } = useWindowDimensions();
  const compact = width < 760;
  const analyticsAvailable = typeof window !== "undefined" && Boolean(backendUrl);
  const emblemSize = Math.min(440, Math.max(250, width * 0.39));
  const visibleNavigation = activePage === "home"
    ? navigationItems
    : activePage === "order"
      ? [{ label: "Back to services", section: "services" as const }]
      : [{ label: "Back to home", section: "top" as const }];

  useEffect(() => {
    if (typeof document === "undefined") return;

    const title = activePage === "creed"
      ? "Customer Creed | Presidential Xoticz"
      : activePage === "feedback"
        ? "Customer Feedback | Presidential Xoticz"
        : pageTitle;
    const descriptionText = activePage === "creed"
      ? "The Presidential Xoticz customer creed: service, courtesy, follow-through, and continual improvement."
      : activePage === "feedback"
        ? "Tell Presidential Xoticz how we did: rate your purchase, the quality, and the fit."
        : pageDescription;

    document.title = title;
    let description = document.head.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!description) {
      description = document.createElement("meta");
      description.name = "description";
      document.head.appendChild(description);
    }
    description.content = descriptionText;
  }, [activePage]);

  useEffect(() => {
    setAnalyticsConsent(readAnalyticsConsent());
  }, []);

  useEffect(() => {
    trackWebsiteEvent({
      backendUrl,
      eventType: "page_view",
      page: activePage,
    });
  }, [activePage, analyticsConsent, backendUrl]);

  const saveAnalyticsChoice = (consent: "accepted" | "declined") => {
    writeAnalyticsConsent(consent);
    setAnalyticsConsent(consent);
    setPrivacyChoicesOpen(false);
  };

  const navigateTo = (
    section: SectionName,
    eventType: "navigation" | "cta_click" = "cta_click",
    action: AnalyticsAction = section,
  ) => {
    trackWebsiteEvent({
      backendUrl,
      eventType,
      page: activePage,
      action,
    });
    const target = section === "benefits" || section === "collection" || section === "closing"
      ? sectionRefs.current[section]
      : undefined;

    if (section === "services") {
      setActivePage("services");
      scrollView.current?.scrollTo({ y: 0, animated: false });
    } else if (section === "creed") {
      setActivePage("creed");
      scrollView.current?.scrollTo({ y: 0, animated: false });
    } else if (section === "order") {
      setActivePage("order");
      scrollView.current?.scrollTo({ y: 0, animated: false });
    } else if (section === "feedback") {
      setActivePage("feedback");
      scrollView.current?.scrollTo({ y: 0, animated: false });
    } else if (section === "about") {
      setActivePage("about");
      scrollView.current?.scrollTo({ y: 0, animated: false });
    } else if (section === "top") {
      setActivePage("home");
      scrollView.current?.scrollTo({ y: 0, animated: true });
    } else if (target) {
      target.measureInWindow((_targetX, targetY) => {
        safeArea.current?.measureInWindow((_safeAreaX, safeAreaY) => {
          const y = scrollOffset.current + targetY - safeAreaY;
          scrollView.current?.scrollTo({ y, animated: true });
        });
      });
    }
    setMenuOpen(false);
  };

  const renderNavigation = () =>
    visibleNavigation.map((item) => (
      <Pressable
        accessibilityRole="button"
        key={item.section}
        onPress={() => navigateTo(item.section, "navigation")}
        style={styles.navButton}
      >
        <Text style={styles.navText}>{item.label}</Text>
      </Pressable>
    ));

  return (
    <SafeAreaView ref={safeArea} style={styles.safeArea}>
      <StatusBar style="light" />
      <ScrollView
        onScroll={(event) => { scrollOffset.current = event.nativeEvent.contentOffset.y; }}
        ref={scrollView}
        scrollEventThrottle={16}
        style={styles.page}
      >
        <LinearGradient
          colors={[colors.onyx, colors.onyx]}
          end={{ x: 1, y: 0 }}
          start={{ x: 0, y: 0 }}
          style={styles.header}
        >
          <View style={styles.headerInner}>
            <Pressable
              accessibilityLabel="Presidential Xoticz home"
              accessibilityRole="button"
              onPress={() => navigateTo("top", "navigation")}
              style={styles.wordmark}
            >
              <Image
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                resizeMode="contain"
                source={require("./p-leaf-gold.png")}
                style={styles.headerLogo}
              />
              <View>
                <Text style={styles.brandName}>PRESIDENTIAL</Text>
                <Text style={styles.brandSubname}>XOTICZ, LLC</Text>
              </View>
            </Pressable>
            {compact ? (
              <Pressable
                accessibilityLabel={menuOpen ? "Close navigation" : "Open navigation"}
                accessibilityRole="button"
                accessibilityState={{ expanded: menuOpen }}
                onPress={() => setMenuOpen((open) => !open)}
                style={styles.menuButton}
              >
                <Text style={styles.menuButtonText}>{menuOpen ? "Close" : "Menu"}</Text>
              </Pressable>
            ) : (
              <View style={styles.desktopNavigation}>{renderNavigation()}</View>
            )}
          </View>
          {compact && menuOpen ? (
            <View style={styles.mobileNavigation}>{renderNavigation()}</View>
          ) : null}
        </LinearGradient>

        {activePage === "home" ? (
          <>
        <LinearGradient
          colors={[colors.onyx, colors.onyx]}
          end={{ x: 1, y: 1 }}
          start={{ x: 0, y: 0 }}
          style={styles.heroBand}
        >
          <View style={[styles.hero, compact && styles.heroCompact]}>
            <View style={[styles.heroCopy, compact && styles.heroCopyCompact]}>
              <Text style={styles.eyebrow}>{t("hero.eyebrow")}</Text>
              <Text
                accessibilityRole="header"
                aria-level={1}
                style={[styles.heroTitle, compact && styles.heroTitleCompact]}
              >
                {t("hero.title")}
              </Text>
              <Text style={styles.heroDescription}>
                {t("hero.description")}
              </Text>
              <View style={[styles.heroActions, compact && styles.heroActionsCompact]}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigateTo("services")}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>{t("hero.primaryButton")}</Text>
                  <Text aria-hidden style={styles.buttonArrow}>
                    →
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigateTo("order", "cta_click", "hero_order")}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>{t("hero.secondaryButton")}</Text>
                </Pressable>
              </View>
              <Text style={styles.heroFootnote}>{t("hero.footnote")}</Text>
            </View>
            <View style={[styles.emblemFrame, { width: emblemSize, height: emblemSize }]}>
              <Image
                accessibilityLabel={heroImage?.alt || "Presidential Xoticz gorilla holding a glass brand emblem"}
                resizeMode="contain"
                source={heroImage ? { uri: siteImageUrl(heroImage) } : require("./Brandy Glass.png")}
                style={styles.emblem}
              />
            </View>
          </View>
          <View style={styles.heroRule} />
          <View style={[styles.heroCaption, compact && styles.heroCaptionCompact]}>
            <Text style={styles.captionText}>CHARACTER, WITHOUT COMPROMISE</Text>
            <Text style={styles.captionText}>38° 34' 54" N&nbsp; 121° 29' 40" W</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => navigateTo("benefits")}
            style={styles.scrollCue}
          >
            <Text style={styles.scrollCueText}>SCROLL TO EXPLORE</Text>
            <Text aria-hidden style={styles.scrollCueArrow}>↓</Text>
          </Pressable>
        </LinearGradient>

        <HomepageSections
          compact={compact}
          onNavigate={navigateTo}
          sectionRefs={sectionRefs}
        />
          </>
        ) : activePage === "services" ? (
          <ServicesPage
            compact={compact}
            onStartCustomOrder={() => navigateTo("order", "cta_click", "services_order")}
          />
        ) : activePage === "about" ? (
          <AboutPage compact={compact} onExploreCollection={() => navigateTo("services")} />
        ) : activePage === "creed" ? (
          <CreedPage compact={compact} onStartOrder={() => navigateTo("order")} />
        ) : activePage === "feedback" ? (
          <FeedbackPage compact={compact} backendUrl={process.env.EXPO_PUBLIC_BACKEND_URL ?? ""} />
        ) : (
          <OrderPage compact={compact} backendUrl={process.env.EXPO_PUBLIC_BACKEND_URL ?? ""} />
        )}

        <LinearGradient
          colors={[colors.onyx, colors.onyx]}
          end={{ x: 1, y: 0 }}
          start={{ x: 0, y: 0 }}
          style={styles.footer}
        >
          <View style={styles.footerInner}>
            <Text style={styles.footerBrand}>PRESIDENTIAL XOTICZ, LLC</Text>
            <Text style={styles.footerNote}>SACRAMENTO, CA · EST. 2026</Text>
            <View style={styles.footerLinks}>
              <Pressable
                accessibilityRole="link"
                onPress={() => navigateTo("feedback")}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>Share your feedback</Text>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                onPress={() => Linking.openURL(`${backendUrl.replace(/\/+$/, "")}/privacy`)}
                style={styles.footerLink}
              >
                <Text style={styles.footerLinkText}>Privacy policy</Text>
              </Pressable>
              {analyticsAvailable ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setPrivacyChoicesOpen(true)}
                  style={styles.footerLink}
                >
                  <Text style={styles.footerLinkText}>Privacy choices</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </LinearGradient>
      </ScrollView>
      {analyticsAvailable && (privacyChoicesOpen || analyticsConsent === "unknown") ? (
        <PrivacyChoicesPrompt
          onAccept={() => saveAnalyticsChoice("accepted")}
          onDecline={() => saveAnalyticsChoice("declined")}
          onOpenPolicy={() => Linking.openURL(`${backendUrl.replace(/\/+$/, "")}/privacy`)}
        />
      ) : null}
    </SafeAreaView>
  );
}

const serviceDetails = [
  {
    title: "DTF Graphic Printing",
    description:
      "DTF (Direct-to-Film) printing is a modern way to put full-color, highly detailed designs onto clothing that won't crack, peel, or fade — even after dozens of washes. Unlike older printing methods, DTF works on almost any fabric, in any color, and holds up to everyday wear far longer.",
    idealFor:
      "Anyone who wants a bold, vivid design on a t-shirt, hoodie, or jacket that still looks brand new a year from now — whether it's one custom piece for yourself or a full batch for your brand, event, or team.",
  },
  {
    title: "Custom Apparel Printing",
    description:
      "Bring your own design, logo, or idea, and we'll print it directly onto shirts, hoodies, hats, joggers, or any clothing item you choose. You pick the garment, the placement, and the colors — we handle the printing and make sure it looks exactly how you imagined.",
    idealFor:
      "Individuals creating a personal streetwear piece, small businesses building branded merchandise, or groups ordering matching apparel for a team, event, or celebration.",
  },
  {
    title: "Custom Print on Cups, Mugs & Accessories",
    description:
      "Not just clothing — we also print your designs onto cups, mugs, tumblers, and other everyday accessories. It's a simple way to extend your brand or personal style beyond apparel, using the same quality printing process across every item.",
    idealFor:
      "Businesses wanting branded merchandise for customers or employees, or anyone looking for a matching gift set, event favor, or personal accessory that fits their style.",
  },
  {
    title: "Bulk Orders for Teams & Businesses",
    description:
      "Need more than a few pieces? We handle larger orders for businesses, sports teams, schools, and events — with consistent print quality across every single item, no matter the order size. Just send your design and quantity, and we'll take care of the rest.",
    idealFor:
      "Business owners, team organizers, and event planners who need reliable, professional printing across a larger quantity of items, delivered on time.",
  },
] as const;

function ServicesPage({
  compact,
  onStartCustomOrder,
}: {
  compact: boolean;
  onStartCustomOrder: () => void;
}) {
  return (
    <>
      <LinearGradient
        colors={[colors.onyx, colors.onyx]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.servicesIntro}
      >
        <View style={styles.servicesIntroInner}>
          <Text style={styles.eyebrow}>PRESIDENTIAL XOTICZ SERVICES</Text>
          <Text style={[styles.servicesTitle, compact && styles.servicesTitleCompact]}>
            Custom Printing, Done Right.
          </Text>
          <Text style={styles.servicesDescription}>
            From your favorite hoodie to your morning coffee mug — we turn any
            design into a durable, professional print on almost any surface.
          </Text>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={[colors.onyxRaised, colors.onyxRaised]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.servicesList}
      >
        <View style={[styles.serviceGrid, compact && styles.serviceGridCompact]}>
          {serviceDetails.map((service, index) => (
            <View
              key={service.title}
              style={[styles.serviceItem, compact && styles.serviceItemCompact]}
            >
              <Text style={styles.valueIndex}>0{index + 1} / SERVICE</Text>
              <Text style={styles.serviceTitle}>{service.title}</Text>
              <Text style={styles.serviceDescription}>{service.description}</Text>
              <View style={styles.idealFor}>
                <Text style={styles.idealForLabel}>IDEAL FOR</Text>
                <Text style={styles.idealForText}>{service.idealFor}</Text>
              </View>
            </View>
          ))}
        </View>
      </LinearGradient>

      <LinearGradient
        colors={[colors.onyx, colors.onyx]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.servicesClosing}
      >
        <View style={styles.servicesClosingInner}>
          <Text style={styles.sectionEyebrowGold}>READY WHEN YOU ARE</Text>
          <Text style={[styles.signatureTitle, compact && styles.servicesClosingTitle]}>
            Have a Design in Mind? Let&apos;s Bring It to Life.
          </Text>
          <Text style={styles.signatureDescription}>
            Whatever you&apos;re printing — one shirt or one hundred, we make sure
            it turns out exactly the way you pictured it.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onStartCustomOrder}
            style={[styles.primaryButton, styles.orderButton]}
          >
            <Text style={styles.primaryButtonText}>Start Your Custom Order</Text>
            <Text aria-hidden style={styles.buttonArrow}>
              →
            </Text>
          </Pressable>
        </View>
      </LinearGradient>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.onyx },
  page: { flex: 1, backgroundColor: colors.onyxRaised },
  header: {},
  headerInner: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 1200,
    minHeight: 88,
    paddingHorizontal: 28,
    width: "100%",
  },
  wordmark: { alignItems: "center", flexDirection: "row", gap: 12 },
  headerLogo: { height: 46, width: 37 },
  brandName: { color: colors.gold, fontFamily: fonts.heading, fontSize: 15, fontWeight: "700", letterSpacing: 1.5 },
  brandSubname: { color: colors.gold, fontSize: 13, letterSpacing: 2.4, marginTop: 3, fontFamily: fonts.body },
  desktopNavigation: { alignItems: "center", flexDirection: "row", gap: 30 },
  navButton: { justifyContent: "center", minHeight: 44, paddingHorizontal: 4 },
  navText: { color: colors.ivory, fontSize: 15, letterSpacing: 0.4, fontFamily: fonts.body },
  menuButton: { borderColor: colors.gold, borderRadius: radius.pill, borderWidth: 1, justifyContent: "center", minHeight: 44, paddingHorizontal: 18 },
  menuButtonText: { color: colors.gold, fontSize: 15, fontFamily: fonts.body },
  mobileNavigation: { borderTopColor: colors.line, borderTopWidth: 1, paddingHorizontal: 20 },
  heroBand: { paddingBottom: 22, paddingHorizontal: 24 },
  hero: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 1160,
    minHeight: 580,
    paddingVertical: 44,
    width: "100%",
  },
  heroCompact: { flexDirection: "column-reverse", gap: 28, paddingHorizontal: 0, paddingVertical: 32 },
  heroCopy: { flex: 1, maxWidth: 520, paddingRight: 32, width: "100%" },
  heroCopyCompact: { paddingRight: 0 },
  eyebrow: { color: colors.gold, fontSize: 13, letterSpacing: 2.6, marginBottom: 22, fontFamily: fonts.body },
  heroTitle: {
    color: colors.ivory,
    fontFamily: fonts.heading,
    fontSize: 60,
    fontWeight: "700",
    lineHeight: 67,
    maxWidth: 500,
  },
  heroTitleCompact: { fontSize: 42, lineHeight: 48 },
  heroDescription: { color: colors.ivoryMuted, fontSize: 15, lineHeight: 25, marginTop: 22, maxWidth: 440, fontFamily: fonts.body },
  heroActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 30 },
  heroActionsCompact: { alignItems: "stretch", flexDirection: "column" },
  primaryButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    flexDirection: "row",
    gap: 20,
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: 20,
  },
  secondaryButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderColor: colors.gold,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 20,
  },
  secondaryButtonText: { color: colors.gold, fontSize: 15, fontWeight: "600", fontFamily: fonts.body },
  primaryButtonText: { color: colors.onyx, fontSize: 15, fontWeight: "600", fontFamily: fonts.body },
  buttonArrow: { color: colors.onyx, fontSize: 14, fontFamily: fonts.body },
  heroFootnote: { color: colors.mute, fontSize: 13, letterSpacing: 2.5, marginTop: 35, fontFamily: fonts.body },
  emblemFrame: {
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
    overflow: "hidden",
  },
  emblem: { height: "100%", width: "100%" },
  heroRule: { alignSelf: "center", backgroundColor: colors.onyx, height: 1, maxWidth: 1160, width: "100%" },
  heroCaption: {
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 1160,
    paddingTop: 15,
    width: "100%",
  },
  heroCaptionCompact: { alignItems: "center", flexDirection: "column", gap: 6 },
  scrollCue: { alignItems: "center", alignSelf: "center", flexDirection: "row", gap: 9, marginTop: 12, minHeight: 44 },
  scrollCueText: { color: colors.mute, fontSize: 13, letterSpacing: 1.7, fontFamily: fonts.body },
  scrollCueArrow: { color: colors.gold, fontSize: 14, fontFamily: fonts.body },
  captionText: { color: colors.mute, fontSize: 13, letterSpacing: 1.4, fontFamily: fonts.body },
  storySection: { paddingHorizontal: 26, paddingVertical: 92 },
  contentWidth: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  sectionEyebrow: { color: colors.gold, fontSize: 13, letterSpacing: 2.2, marginBottom: 17, fontFamily: fonts.body },
  sectionTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 42, lineHeight: 52 },
  storyIntro: { color: colors.ivoryMuted, fontSize: 16, lineHeight: 27, marginTop: 17, maxWidth: 680, fontFamily: fonts.body },
  valuesRow: {
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 44,
    paddingTop: 14,
  },
  valuesColumn: { flexDirection: "column", marginTop: 38 },
  value: { borderBottomColor: colors.line, borderBottomWidth: 1, padding: 20, width: "50%" },
  valueCompact: { paddingBottom: 20, paddingHorizontal: 0, paddingTop: 18, width: "100%" },
  valueIndex: { color: colors.gold, fontSize: 13, letterSpacing: 1, fontFamily: fonts.body },
  valueTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 24, marginTop: 17 },
  valueCopy: { color: colors.ivoryMuted, fontSize: 13, lineHeight: 21, marginTop: 8, fontFamily: fonts.body },
  signatureBand: { paddingHorizontal: 26, paddingVertical: 70 },
  signatureInner: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 1080,
    width: "100%",
  },
  signatureCompact: { alignItems: "flex-start", flexDirection: "column", gap: 28 },
  signatureCopy: { maxWidth: 610 },
  sectionEyebrowGold: { color: colors.gold, fontSize: 13, letterSpacing: 2.2, marginBottom: 13, fontFamily: fonts.body },
  signatureTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 46, lineHeight: 56 },
  signatureDescription: { color: colors.ivoryMuted, fontSize: 14, lineHeight: 24, marginTop: 12, maxWidth: 540, fontFamily: fonts.body },
  servicesIntro: { paddingHorizontal: 26, paddingVertical: 84 },
  servicesIntroInner: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  servicesTitle: {
    color: colors.ivory,
    fontFamily: fonts.heading,
    fontSize: 58,
    fontWeight: "700",
    lineHeight: 66,
    maxWidth: 760,
  },
  servicesTitleCompact: { fontSize: 42, lineHeight: 49 },
  servicesDescription: { color: colors.ivoryMuted, fontSize: 16, lineHeight: 27, marginTop: 18, maxWidth: 720, fontFamily: fonts.body },
  servicesList: { paddingHorizontal: 26, paddingVertical: 52 },
  serviceGrid: { alignSelf: "center", flexDirection: "row", flexWrap: "wrap", maxWidth: 1080, width: "100%" },
  serviceGridCompact: { flexDirection: "column" },
  serviceItem: { borderTopColor: colors.line, borderTopWidth: 1, padding: 26, width: "50%" },
  serviceItemCompact: { paddingHorizontal: 0, paddingVertical: 26, width: "100%" },
  serviceTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 28, lineHeight: 36, marginTop: 16 },
  serviceDescription: { color: colors.ivoryMuted, fontSize: 14, lineHeight: 23, marginTop: 14, fontFamily: fonts.body },
  idealFor: { borderLeftColor: colors.brass, borderLeftWidth: 2, marginTop: 22, paddingLeft: 14 },
  idealForLabel: { color: colors.gold, fontSize: 13, letterSpacing: 1.8, fontFamily: fonts.body },
  idealForText: { color: colors.ivory, fontSize: 13, lineHeight: 21, marginTop: 7, fontFamily: fonts.body },
  servicesClosing: { paddingHorizontal: 26, paddingVertical: 68 },
  servicesClosingInner: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  servicesClosingTitle: { fontSize: 38, lineHeight: 46, fontFamily: fonts.body },
  orderButton: { marginTop: 26 },
  incentiveText: { alignSelf: "center", color: colors.ivoryMuted, fontSize: 13, marginTop: 24, maxWidth: 1080, textAlign: "right", width: "100%", fontFamily: fonts.body },
  incentiveCompact: { textAlign: "left" },
  outlineButton: {
    alignItems: "center",
    borderColor: colors.gold,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: 20,
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: 16,
  },
  outlineButtonText: { color: colors.gold, fontSize: 15, fontFamily: fonts.body },
  footer: { paddingHorizontal: 26, paddingVertical: 23 },
  footerInner: {
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
    maxWidth: 1080,
    width: "100%",
  },
  footerBrand: { color: colors.ivory, fontSize: 13, letterSpacing: 1.5, fontFamily: fonts.body },
  footerNote: { color: colors.mute, fontSize: 13, letterSpacing: 1.1, fontFamily: fonts.body },
  footerLinks: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
  footerLink: { justifyContent: "center", minHeight: 44, paddingHorizontal: 8 },
  footerLinkText: { color: colors.gold, fontSize: 13, textDecorationLine: "underline", fontFamily: fonts.body },
});