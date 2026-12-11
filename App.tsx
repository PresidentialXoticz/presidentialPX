import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import AboutPage from "./AboutPage";
import OrderPage from "./OrderPage";
import CreedPage from "./CreedPage";
import AdminPage from "./AdminPage";
import { SiteTextProvider, useSiteImages, useSiteText } from "./SiteText";
import HomepageSections, { type HomepageSectionRefs } from "./HomepageSections";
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

type SectionName = "top" | "benefits" | "collection" | "closing" | "services" | "about" | "creed" | "order";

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
];

export default function App() {
  const backendUrl = process.env.EXPO_PUBLIC_BACKEND_URL ?? "";
  const isAdmin = typeof window !== "undefined" && window.location.hash === "#admin";
  if (isAdmin) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: "#f4f1e9" }}>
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
  const [activePage, setActivePage] = useState<"home" | "services" | "about" | "creed" | "order">("home");
  const [analyticsConsent, setAnalyticsConsent] = useState<"accepted" | "declined" | "unknown">("unknown");
  const [privacyChoicesOpen, setPrivacyChoicesOpen] = useState(false);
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

    const title = activePage === "creed" ? "Customer Creed | Presidential Xoticz" : pageTitle;
    const descriptionText = activePage === "creed"
      ? "The Presidential Xoticz customer creed: service, courtesy, follow-through, and continual improvement."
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
          colors={["#111b21", "#202b2a"]}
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
              <View style={styles.monogram}>
                <Text style={styles.monogramText}>PX</Text>
              </View>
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
          colors={["#10171f", "#172c31", "#25342f"]}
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
                    -&gt;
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
          <View style={styles.heroCaption}>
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
        ) : (
          <OrderPage compact={compact} backendUrl={process.env.EXPO_PUBLIC_BACKEND_URL ?? ""} />
        )}

        <LinearGradient
          colors={["#0c131a", "#17232a"]}
          end={{ x: 1, y: 0 }}
          start={{ x: 0, y: 0 }}
          style={styles.footer}
        >
          <View style={styles.footerInner}>
            <Text style={styles.footerBrand}>PRESIDENTIAL XOTICZ, LLC</Text>
            <Text style={styles.footerNote}>SACRAMENTO, CA · EST. 2026</Text>
            <View style={styles.footerLinks}>
              <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${backendUrl.replace(/\/+$/, "")}/privacy`)}>
                <Text style={styles.footerLink}>Privacy policy</Text>
              </Pressable>
              {analyticsAvailable ? (
                <Pressable accessibilityRole="button" onPress={() => setPrivacyChoicesOpen(true)}>
                  <Text style={styles.footerLink}>Privacy choices</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </LinearGradient>
      </ScrollView>
      {analyticsAvailable && (privacyChoicesOpen || analyticsConsent === "unknown") ? (
        <View accessibilityRole="summary" style={styles.analyticsPrompt}>
          <Text style={styles.analyticsPromptTitle}>Your privacy choices</Text>
          <Text style={styles.analyticsPromptText}>
            Optional analytics help us understand which pages and order actions are useful. If you accept, we collect anonymous,
            temporary session activity and a referring domain. We do not collect form contents, contact details, uploaded files,
            full URLs, or IP addresses in analytics records. Events are deleted after 90 days. You can decline or change your choice later.
          </Text>
          <View style={styles.analyticsPromptActions}>
            <Pressable accessibilityRole="button" onPress={() => saveAnalyticsChoice("accepted")} style={styles.analyticsAccept}>
              <Text style={styles.analyticsAcceptText}>Accept analytics</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => saveAnalyticsChoice("declined")} style={styles.analyticsDecline}>
              <Text style={styles.analyticsDeclineText}>Decline</Text>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(`${backendUrl.replace(/\/+$/, "")}/privacy`)}>
              <Text style={styles.analyticsPolicyLink}>Privacy policy</Text>
            </Pressable>
          </View>
        </View>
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
        colors={["#10171f", "#1c3438", "#253449"]}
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
        colors={["#f4f1e9", "#e6eee9"]}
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
        colors={["#173a37", "#1c3b45", "#253449"]}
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
              -&gt;
            </Text>
          </Pressable>
        </View>
      </LinearGradient>
    </>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#10171f" },
  page: { flex: 1, backgroundColor: "#f4f1e9" },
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
  monogram: {
    alignItems: "center",
    borderColor: "#c8a45c",
    borderRadius: 24,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  monogramText: { color: "#d5b56e", fontFamily: "Georgia", fontSize: 15 },
  brandName: { color: "#f2efe7", fontFamily: "Georgia", fontSize: 12, letterSpacing: 1.5 },
  brandSubname: { color: "#bcb9ac", fontSize: 9, letterSpacing: 2.4, marginTop: 3 },
  desktopNavigation: { alignItems: "center", flexDirection: "row", gap: 30 },
  navButton: { paddingHorizontal: 4, paddingVertical: 12 },
  navText: { color: "#e4dfd2", fontSize: 12, letterSpacing: 0.4 },
  menuButton: { borderColor: "#6b725f", borderWidth: 1, paddingHorizontal: 15, paddingVertical: 9 },
  menuButtonText: { color: "#f2efe7", fontSize: 12 },
  mobileNavigation: { borderTopColor: "#303a32", borderTopWidth: 1, paddingHorizontal: 20 },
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
  eyebrow: { color: "#d5b56e", fontSize: 10, letterSpacing: 2.6, marginBottom: 22 },
  heroTitle: {
    color: "#f2efe7",
    fontFamily: "Georgia",
    fontSize: 60,
    fontWeight: "400",
    lineHeight: 67,
    maxWidth: 500,
  },
  heroTitleCompact: { fontSize: 42, lineHeight: 48 },
  heroDescription: { color: "#c1c4b9", fontSize: 15, lineHeight: 25, marginTop: 22, maxWidth: 440 },
  heroActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 30 },
  heroActionsCompact: { alignItems: "stretch", flexDirection: "column" },
  primaryButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#c9a55f",
    flexDirection: "row",
    gap: 20,
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: 20,
  },
  secondaryButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderColor: "#c9a55f",
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 20,
  },
  secondaryButtonText: { color: "#f2efe7", fontSize: 12, fontWeight: "600" },
  primaryButtonText: { color: "#101915", fontSize: 12, fontWeight: "600" },
  buttonArrow: { color: "#d7b974", fontSize: 14 },
  heroFootnote: { color: "#8f9689", fontSize: 9, letterSpacing: 2.5, marginTop: 35 },
  emblemFrame: {
    alignItems: "center",
    justifyContent: "center",
    maxWidth: "100%",
    overflow: "hidden",
  },
  emblem: { height: "100%", width: "100%" },
  heroRule: { alignSelf: "center", backgroundColor: "#374038", height: 1, maxWidth: 1160, width: "100%" },
  heroCaption: {
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 1160,
    paddingTop: 15,
    width: "100%",
  },
  scrollCue: { alignItems: "center", alignSelf: "center", flexDirection: "row", gap: 9, paddingTop: 20 },
  scrollCueText: { color: "#a9afa4", fontSize: 9, letterSpacing: 1.7 },
  scrollCueArrow: { color: "#d5b56e", fontSize: 14 },
  captionText: { color: "#92988c", fontSize: 8, letterSpacing: 1.4 },
  storySection: { paddingHorizontal: 26, paddingVertical: 92 },
  contentWidth: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  sectionEyebrow: { color: "#8a713f", fontSize: 10, letterSpacing: 2.2, marginBottom: 17 },
  sectionTitle: { color: "#17251e", fontFamily: "Georgia", fontSize: 42, lineHeight: 52 },
  storyIntro: { color: "#5d6259", fontSize: 16, lineHeight: 27, marginTop: 17, maxWidth: 680 },
  valuesRow: {
    borderTopColor: "#cfc9ba",
    borderTopWidth: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 44,
    paddingTop: 14,
  },
  valuesColumn: { flexDirection: "column", marginTop: 38 },
  value: { borderBottomColor: "#cfc9ba", borderBottomWidth: 1, padding: 20, width: "50%" },
  valueCompact: { paddingBottom: 20, paddingHorizontal: 0, paddingTop: 18, width: "100%" },
  valueIndex: { color: "#99804e", fontSize: 10, letterSpacing: 1 },
  valueTitle: { color: "#17251e", fontFamily: "Georgia", fontSize: 24, marginTop: 17 },
  valueCopy: { color: "#666b62", fontSize: 13, lineHeight: 21, marginTop: 8 },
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
  sectionEyebrowGold: { color: "#d5b56e", fontSize: 10, letterSpacing: 2.2, marginBottom: 13 },
  signatureTitle: { color: "#f2efe7", fontFamily: "Georgia", fontSize: 46, lineHeight: 56 },
  signatureDescription: { color: "#c2c8bc", fontSize: 14, lineHeight: 24, marginTop: 12, maxWidth: 540 },
  servicesIntro: { paddingHorizontal: 26, paddingVertical: 84 },
  servicesIntroInner: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  servicesTitle: {
    color: "#f2efe7",
    fontFamily: "Georgia",
    fontSize: 58,
    fontWeight: "400",
    lineHeight: 66,
    maxWidth: 760,
  },
  servicesTitleCompact: { fontSize: 42, lineHeight: 49 },
  servicesDescription: { color: "#c2c8bc", fontSize: 16, lineHeight: 27, marginTop: 18, maxWidth: 720 },
  servicesList: { paddingHorizontal: 26, paddingVertical: 52 },
  serviceGrid: { alignSelf: "center", flexDirection: "row", flexWrap: "wrap", maxWidth: 1080, width: "100%" },
  serviceGridCompact: { flexDirection: "column" },
  serviceItem: { borderTopColor: "#cfc9ba", borderTopWidth: 1, padding: 26, width: "50%" },
  serviceItemCompact: { paddingHorizontal: 0, paddingVertical: 26, width: "100%" },
  serviceTitle: { color: "#17251e", fontFamily: "Georgia", fontSize: 28, lineHeight: 36, marginTop: 16 },
  serviceDescription: { color: "#555e59", fontSize: 14, lineHeight: 23, marginTop: 14 },
  idealFor: { borderLeftColor: "#b6924d", borderLeftWidth: 2, marginTop: 22, paddingLeft: 14 },
  idealForLabel: { color: "#8a713f", fontSize: 9, letterSpacing: 1.8 },
  idealForText: { color: "#303c36", fontSize: 13, lineHeight: 21, marginTop: 7 },
  servicesClosing: { paddingHorizontal: 26, paddingVertical: 68 },
  servicesClosingInner: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  servicesClosingTitle: { fontSize: 38, lineHeight: 46 },
  orderButton: { marginTop: 26 },
  incentiveText: { alignSelf: "center", color: "#c2c8bc", fontSize: 12, marginTop: 24, maxWidth: 1080, textAlign: "right", width: "100%" },
  incentiveCompact: { textAlign: "left" },
  outlineButton: {
    alignItems: "center",
    borderColor: "#c9a55f",
    borderWidth: 1,
    flexDirection: "row",
    gap: 20,
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: 16,
  },
  outlineButtonText: { color: "#f2efe7", fontSize: 12 },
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
  footerBrand: { color: "#e8e3d6", fontSize: 9, letterSpacing: 1.5 },
  footerNote: { color: "#9b9d90", fontSize: 9, letterSpacing: 1.1 },
  footerLinks: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 16 },
  footerLink: { color: "#d5b56e", fontSize: 11, textDecorationLine: "underline" },
  analyticsPrompt: {
    backgroundColor: "#fff",
    borderColor: "#c8a45c",
    borderRadius: 12,
    borderWidth: 1,
    bottom: 12,
    elevation: 8,
    gap: 10,
    left: 12,
    maxWidth: 720,
    padding: 18,
    position: "absolute",
    right: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    zIndex: 10,
  },
  analyticsPromptTitle: { color: "#111b21", fontSize: 18, fontWeight: "700" },
  analyticsPromptText: { color: "#33414a", fontSize: 13, lineHeight: 19 },
  analyticsPromptActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 10 },
  analyticsAccept: { backgroundColor: "#173a37", borderRadius: 7, paddingHorizontal: 14, paddingVertical: 10 },
  analyticsAcceptText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  analyticsDecline: { borderColor: "#173a37", borderRadius: 7, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 9 },
  analyticsDeclineText: { color: "#173a37", fontSize: 13, fontWeight: "700" },
  analyticsPolicyLink: { color: "#173a37", fontSize: 13, textDecorationLine: "underline" },
});