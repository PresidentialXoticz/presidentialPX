import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import type { ComponentRef, MutableRefObject } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { useSiteImages, useSiteText } from "./SiteText";

export type HomepageSectionName = "benefits" | "collection" | "closing";
export type HomepageNavigationTarget = HomepageSectionName | "services" | "about" | "order";
export type HomepageSectionRefs = Partial<
  Record<HomepageSectionName, ComponentRef<typeof View> | null>
>;

const offerItems = [
  {
    number: "01",
    title: "Custom DTF Design",
    description: "Bring your art or start with an idea for a bold, full-color print.",
  },
  {
    number: "02",
    title: "Premium Materials",
    description: "Prints and garments chosen to look good through everyday wear.",
  },
  {
    number: "03",
    title: "Inclusive Fit",
    description: "Sizing and fit guidance for more bodies, styles, and stories.",
  },
  {
    number: "04",
    title: "Single or Bulk",
    description: "Custom pieces for yourself, or coordinated orders for a group.",
  },
] as const;

const collections = [
  { title: "Apparel", detail: "T-shirts, hoodies, hats, and joggers" },
  { title: "Drinkware", detail: "Cups, mugs, tumblers, and accessories" },
  { title: "Team & Business", detail: "Consistent prints across larger orders" },
] as const;

const proofPoints = [
  {
    stat: "FIT",
    label: "Made for real bodies",
    detail: "Inclusive sizing and true-to-fit guidance help you choose with confidence.",
    basis: "Inclusive apparel",
  },
  {
    stat: "PRINT",
    label: "Made for repeat wear",
    detail: "Full-color prints designed to stay vivid through everyday wear.",
    basis: "Custom printing",
  },
  {
    stat: "SCALE",
    label: "One piece or a team",
    detail: "Custom requests for individuals, businesses, teams, and events.",
    basis: "Single and bulk orders",
  },
] as const;

const questions = [
  {
    question: "What can I customize?",
    answer:
      "Choose apparel such as shirts, hoodies, hats, and joggers, or ask about cups, mugs, tumblers, and other accessories.",
  },
  {
    question: "Can I order just one piece?",
    answer:
      "Yes. Custom requests can be for one piece or a larger batch for a brand, team, business, or event.",
  },
  {
    question: "How does a custom order work?",
    answer:
      "Send your design, item details, sizes, and quantity through the order form. We typically respond within 1–2 business days with pricing, a proof, and a timeline.",
  },
  {
    question: "Which design files can I upload?",
    answer:
      "PNG, JPG, PDF, AI, and SVG files are accepted. Files must be under 10 MB; high resolution (300 DPI) is preferred.",
  },
  {
    question: "How do I choose a size?",
    answer:
      "The brand is designed around inclusive sizing and true-to-fit guidance. Include the sizes you need in a custom request so they can be confirmed with your quote.",
  },
] as const;

export default function HomepageSections({
  compact,
  onNavigate,
  sectionRefs,
}: {
  compact: boolean;
  onNavigate: (section: HomepageNavigationTarget) => void;
  sectionRefs: MutableRefObject<HomepageSectionRefs>;
}) {
  const [openQuestion, setOpenQuestion] = useState<number | null>(null);
  const t = useSiteText();
  const { gallery, urlFor } = useSiteImages();

  return (
    <>
      <View style={[styles.trustBar, compact && styles.trustBarCompact]}>
        <TrustPoint title={t("trust.1.title")} detail={t("trust.1.detail")} />
        <TrustPoint title={t("trust.2.title")} detail={t("trust.2.detail")} />
        <TrustPoint title={t("trust.3.title")} detail={t("trust.3.detail")} />
        <TrustPoint title={t("trust.4.title")} detail={t("trust.4.detail")} />
      </View>

      <LinearGradient
        colors={["#f4f1e9", "#e6eee9"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.offerSection}
      >
        <View
          ref={(instance) => { sectionRefs.current.benefits = instance; }}
          style={styles.contentWidth}
        >
          <Text style={styles.eyebrow}>DESIGNED DIFFERENT</Text>
          <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, compact && styles.sectionTitleCompact]}>
            {t("offer.title")}
          </Text>
          <Text style={styles.offerIntro}>
            {t("offer.intro")}
          </Text>
          <View style={[styles.offerGrid, compact && styles.offerGridCompact]}>
            {offerItems.map((item) => (
              <Pressable
                accessibilityRole="button"
                key={item.number}
                onPress={() => onNavigate("services")}
                style={[styles.offerItem, compact && styles.offerItemCompact]}
              >
                <Text style={styles.itemNumber}>{item.number}</Text>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemDescription}>{item.description}</Text>
                <Text style={styles.itemLink}>Explore service  -&gt;</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={["#111b21", "#1c3438", "#253449"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.collectionSection}
      >
        <View
          ref={(instance) => { sectionRefs.current.collection = instance; }}
          style={styles.contentWidth}
        >
          <Text style={styles.eyebrow}>MADE TO MAKE IT YOURS</Text>
          <Text accessibilityRole="header" aria-level={2} style={[styles.collectionTitle, compact && styles.sectionTitleCompact]}>
            {t("collection.title")}
          </Text>
          <Text style={styles.collectionDescription}>
            {t("collection.description")}
          </Text>
          <View style={[styles.collectionGrid, compact && styles.collectionGridCompact]}>
            {collections.map((item, index) => (
              <Pressable
                accessibilityRole="button"
                key={item.title}
                onPress={() => onNavigate("services")}
                style={[styles.collectionItem, compact && styles.collectionItemCompact]}
              >
                <Text style={styles.collectionNumber}>0{index + 1}</Text>
                <Text style={styles.collectionItemTitle}>{item.title}</Text>
                <Text style={styles.collectionItemDetail}>{item.detail}</Text>
                <Text style={styles.collectionLink}>View custom options  -&gt;</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate("services")}
            style={styles.collectionButton}
          >
            <Text style={styles.collectionButtonText}>{t("collection.button")}</Text>
            <Text aria-hidden style={styles.collectionArrow}>
              -&gt;
            </Text>
          </Pressable>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={["#efebe2", "#f6f3ec"]}
        end={{ x: 1, y: 0 }}
        start={{ x: 0, y: 0 }}
        style={styles.proofSection}
      >
        <View style={styles.contentWidth}>
          <View style={styles.proofHeading}>
            <Text style={styles.eyebrow}>QUALITY YOU CAN FEEL</Text>
            <Text accessibilityRole="header" aria-level={2} style={[styles.proofTitle, compact && styles.proofTitleCompact]}>
              {t("quality.title")}
            </Text>
            <Text style={styles.proofDescription}>
              {t("quality.description")}
            </Text>
          </View>
          <View style={[styles.proofGrid, compact && styles.proofGridCompact]}>
            {proofPoints.map((item) => (
              <View key={item.stat} style={[styles.proofCard, compact && styles.proofCardCompact]}>
                <Text style={styles.proofStat}>{item.stat}</Text>
                <Text style={styles.proofLabel}>{item.label}</Text>
                <Text style={styles.proofDetail}>{item.detail}</Text>
                <Text style={styles.proofBasis}>{item.basis}</Text>
              </View>
            ))}
          </View>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={["#f4f1e9", "#e6eee9"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.storySection}
      >
        <View style={[styles.storyInner, compact && styles.storyInnerCompact]}>
          <View style={styles.storyMark}>
            <Text style={styles.storyMarkText}>PX</Text>
          </View>
          <View style={styles.storyCopy}>
            <Text style={styles.eyebrow}>A BRAND BUILT TO INCLUDE</Text>
            <Text accessibilityRole="header" aria-level={2} style={[styles.storyTitle, compact && styles.storyTitleCompact]}>
              {t("story.title")}
            </Text>
            <Text style={styles.storyDescription}>
              {t("story.description")}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => onNavigate("about")}
              style={styles.storyLink}
            >
              <Text style={styles.storyLinkText}>Read Our Story</Text>
              <Text style={styles.storyArrow}>- &gt;</Text>
            </Pressable>
          </View>
        </View>
      </LinearGradient>

      {gallery.length ? (
        <View style={styles.gallerySection}>
          <View style={styles.contentWidth}>
            <Text accessibilityRole="header" aria-level={2} style={[styles.sectionTitle, compact && styles.sectionTitleCompact]}>
              {t("gallery.title")}
            </Text>
            <View style={styles.galleryGrid}>
              {gallery.map((image) => (
                <View key={image.id} style={[styles.galleryItem, compact && styles.galleryItemCompact]}>
                  <Image
                    accessibilityLabel={image.alt || "Presidential Xoticz custom work"}
                    resizeMode="cover"
                    source={{ uri: urlFor(image) }}
                    style={styles.galleryImage}
                  />
                  {image.alt ? <Text style={styles.galleryCaption}>{image.alt}</Text> : null}
                </View>
              ))}
            </View>
          </View>
        </View>
      ) : null}

      <LinearGradient
        colors={["#10171f", "#192d33"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.faqSection}
      >
        <View style={styles.faqInner}>
          <Text style={styles.eyebrow}>BEFORE YOU ORDER</Text>
          <Text accessibilityRole="header" aria-level={2} style={[styles.faqTitle, compact && styles.faqTitleCompact]}>
            {t("faq.title")}
          </Text>
          <View style={styles.faqList}>
            {questions.map((item, index) => {
              const isOpen = openQuestion === index;
              return (
                <View key={item.question} style={styles.faqItem}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: isOpen }}
                    onPress={() => setOpenQuestion(isOpen ? null : index)}
                    style={styles.faqQuestion}
                  >
                    <Text style={styles.faqQuestionText}>{item.question}</Text>
                    <Text aria-hidden style={styles.faqToggle}>{isOpen ? "−" : "+"}</Text>
                  </Pressable>
                  {isOpen ? <Text style={styles.faqAnswer}>{item.answer}</Text> : null}
                </View>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate("services")}
            style={styles.faqLink}
          >
            <Text style={styles.faqLinkText}>See all services</Text>
            <Text style={styles.faqToggle}>- &gt;</Text>
          </Pressable>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={["#173a37", "#1c3b45", "#253449"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.closingSection}
      >
        <View
          ref={(instance) => { sectionRefs.current.closing = instance; }}
          style={[styles.closingInner, compact && styles.closingInnerCompact]}
        >
          <View style={styles.closingCopy}>
            <Text style={styles.eyebrow}>YOUR STYLE. YOUR STORY.</Text>
            <Text accessibilityRole="header" aria-level={2} style={[styles.closingTitle, compact && styles.closingTitleCompact]}>
              {t("closing.title")}
            </Text>
            <Text style={styles.closingDescription}>
              {t("closing.description")}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate("services")}
            style={styles.closingButton}
          >
            <Text style={styles.closingButtonText}>{t("closing.button")}</Text>
            <Text aria-hidden style={styles.closingArrow}>
              -&gt;
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => onNavigate("order")}
            style={styles.closingOrderLink}
          >
            <Text style={styles.closingOrderText}>{t("closing.orderLink")}</Text>
          </Pressable>
        </View>
      </LinearGradient>
    </>
  );
}

function TrustPoint({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.trustPoint}>
      <Text style={styles.trustTitle}>{title}</Text>
      <Text style={styles.trustDetail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  gallerySection: { backgroundColor: "#f4f1e9", paddingVertical: 64, paddingHorizontal: 20 },
  galleryGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginTop: 24 },
  galleryItem: { width: "31.5%", gap: 8 },
  galleryItemCompact: { width: "100%" },
  galleryImage: { width: "100%", aspectRatio: 1, borderRadius: 12, backgroundColor: "#e6eee9" },
  galleryCaption: { fontSize: 15, lineHeight: 22, color: "#33414a" },
  contentWidth: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  trustBar: {
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    maxWidth: 1160,
    paddingHorizontal: 24,
    paddingVertical: 22,
    width: "100%",
  },
  trustBarCompact: { justifyContent: "flex-start", paddingHorizontal: 20 },
  trustPoint: { minWidth: 145, paddingHorizontal: 10, paddingVertical: 8 },
  trustTitle: { color: "#26342f", fontSize: 12, fontWeight: "600" },
  trustDetail: { color: "#77766e", fontSize: 11, marginTop: 4 },
  offerSection: { paddingHorizontal: 26, paddingVertical: 78 },
  offerIntro: { color: "#5c665f", fontSize: 15, lineHeight: 24, marginTop: 12, maxWidth: 690 },
  eyebrow: { color: "#8a713f", fontSize: 10, letterSpacing: 2.2, marginBottom: 14 },
  sectionTitle: { color: "#17251e", fontFamily: "Georgia", fontSize: 42, lineHeight: 50 },
  sectionTitleCompact: { fontSize: 34, lineHeight: 41 },
  offerGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 26 },
  offerGridCompact: { flexDirection: "column" },
  offerItem: {
    borderTopColor: "#cfc9ba",
    borderTopWidth: 1,
    minHeight: 185,
    paddingHorizontal: 18,
    paddingVertical: 20,
    width: "25%",
  },
  offerItemCompact: { minHeight: 0, paddingHorizontal: 0, width: "100%" },
  itemNumber: { color: "#99804e", fontSize: 10, letterSpacing: 1 },
  itemTitle: { color: "#17251e", fontFamily: "Georgia", fontSize: 22, lineHeight: 29, marginTop: 15 },
  itemDescription: { color: "#5c665f", fontSize: 13, lineHeight: 21, marginTop: 9 },
  itemLink: { color: "#745c30", fontSize: 11, marginTop: 14 },
  collectionSection: { paddingHorizontal: 26, paddingVertical: 82 },
  collectionTitle: { color: "#f2efe7", fontFamily: "Georgia", fontSize: 43, lineHeight: 52, maxWidth: 720 },
  collectionDescription: { color: "#c2c8bc", fontSize: 14, lineHeight: 23, marginTop: 12, maxWidth: 660 },
  collectionGrid: { flexDirection: "row", gap: 14, marginTop: 33 },
  collectionGridCompact: { flexDirection: "column" },
  collectionItem: {
    borderColor: "#52605a",
    borderRadius: 4,
    borderWidth: 1,
    flex: 1,
    minHeight: 168,
    padding: 19,
  },
  collectionItemCompact: { minHeight: 0 },
  collectionNumber: { color: "#d5b56e", fontSize: 10, letterSpacing: 1 },
  collectionItemTitle: { color: "#f2efe7", fontFamily: "Georgia", fontSize: 24, marginTop: 16 },
  collectionItemDetail: { color: "#c2c8bc", fontSize: 12, lineHeight: 19, marginTop: 8 },
  collectionLink: { color: "#dfc483", fontSize: 11, marginTop: 16 },
  collectionButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: "#c9a55f",
    flexDirection: "row",
    gap: 24,
    justifyContent: "space-between",
    marginTop: 26,
    minHeight: 48,
    paddingHorizontal: 18,
  },
  collectionButtonText: { color: "#101915", fontSize: 12, fontWeight: "600" },
  collectionArrow: { color: "#101915", fontSize: 14 },
  proofSection: { paddingHorizontal: 26, paddingVertical: 78 },
  proofHeading: { alignSelf: "center", marginBottom: 38, maxWidth: 620, width: "100%" },
  proofTitle: { color: "#1f2023", fontFamily: "Georgia", fontSize: 38, lineHeight: 46 },
  proofTitleCompact: { fontSize: 32, lineHeight: 39 },
  proofDescription: { color: "#6b675f", fontSize: 15, lineHeight: 24, marginTop: 12 },
  proofGrid: { flexDirection: "row", gap: 20 },
  proofGridCompact: { flexDirection: "column" },
  proofCard: { backgroundColor: "#f6f3ec", borderRadius: 8, flex: 1, padding: 26 },
  proofCardCompact: { flex: 0, flexBasis: "auto", flexShrink: 0, padding: 22 },
  proofStat: { color: "#6e1e2b", fontFamily: "Georgia", fontSize: 29, fontWeight: "700" },
  proofLabel: { color: "#1f2023", fontSize: 15, fontWeight: "600", marginTop: 12 },
  proofDetail: { color: "#5a5853", fontSize: 13, lineHeight: 21, marginTop: 8 },
  proofBasis: { color: "#8a867d", fontSize: 11, marginTop: 16 },
  storySection: { paddingHorizontal: 26, paddingVertical: 82 },
  storyInner: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 42,
    maxWidth: 1080,
    width: "100%",
  },
  storyInnerCompact: { alignItems: "flex-start", flexDirection: "column", gap: 26 },
  storyMark: {
    alignItems: "center",
    borderColor: "#b6924d",
    borderRadius: 90,
    borderWidth: 1,
    height: 180,
    justifyContent: "center",
    width: 180,
  },
  storyMarkText: { color: "#99804e", fontFamily: "Georgia", fontSize: 48 },
  storyCopy: { flex: 1, maxWidth: 720 },
  storyTitle: { color: "#17251e", fontFamily: "Georgia", fontSize: 38, lineHeight: 47 },
  storyTitleCompact: { fontSize: 32, lineHeight: 40 },
  storyDescription: { color: "#5c665f", fontSize: 14, lineHeight: 23, marginTop: 14 },
  storyLink: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 14, marginTop: 20, minHeight: 40 },
  storyLinkText: { color: "#735a2e", fontSize: 12, fontWeight: "600" },
  storyArrow: { color: "#735a2e", fontSize: 13 },
  faqSection: { paddingHorizontal: 26, paddingVertical: 80 },
  faqInner: { alignSelf: "center", maxWidth: 840, width: "100%" },
  faqTitle: { color: "#f2efe7", fontFamily: "Georgia", fontSize: 42, lineHeight: 50 },
  faqTitleCompact: { fontSize: 34, lineHeight: 42 },
  faqList: { marginTop: 20 },
  faqItem: { borderBottomColor: "#46534f", borderBottomWidth: 1 },
  faqQuestion: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", minHeight: 58, paddingVertical: 14 },
  faqQuestionText: { color: "#f2efe7", flex: 1, fontSize: 14, fontWeight: "500", paddingRight: 15 },
  faqToggle: { color: "#d5b56e", fontSize: 20 },
  faqAnswer: { color: "#c2c8bc", fontSize: 13, lineHeight: 22, paddingBottom: 18, paddingRight: 28 },
  faqLink: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 14, marginTop: 19, minHeight: 40 },
  faqLinkText: { color: "#dfc483", fontSize: 12, fontWeight: "600" },
  closingSection: { paddingHorizontal: 26, paddingVertical: 74 },
  closingInner: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    maxWidth: 1080,
    width: "100%",
  },
  closingInnerCompact: { alignItems: "flex-start", flexDirection: "column", gap: 24 },
  closingCopy: { maxWidth: 650 },
  closingTitle: { color: "#f2efe7", fontFamily: "Georgia", fontSize: 44, lineHeight: 54 },
  closingTitleCompact: { fontSize: 36, lineHeight: 44 },
  closingDescription: { color: "#c2c8bc", fontSize: 14, lineHeight: 23, marginTop: 10 },
  closingButton: {
    alignItems: "center",
    backgroundColor: "#c9a55f",
    flexDirection: "row",
    gap: 24,
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: 18,
  },
  closingButtonText: { color: "#101915", fontSize: 12, fontWeight: "600" },
  closingArrow: { color: "#101915", fontSize: 14 },
  closingOrderLink: { marginTop: 14, minHeight: 36, justifyContent: "center" },
  closingOrderText: { color: "#d8dfd5", fontSize: 12 },
});