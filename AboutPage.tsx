import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

const coreValues = [
  {
    title: "Quality Without Compromise",
    description:
      "Every print and every garment goes through the same standard, whether it's a single custom order or a hundred-piece batch — no shortcuts, ever.",
  },
  {
    title: "Made for Everyone",
    description:
      "We design and size with every body, age, and background in mind, because great style shouldn't be limited to one type of customer.",
  },
  {
    title: "Honesty You Can Count On",
    description:
      "From clear pricing to real turnaround times, we tell you exactly what to expect — no surprises, no fine print.",
  },
] as const;

export default function AboutPage({
  compact,
  onExploreCollection,
}: {
  compact: boolean;
  onExploreCollection: () => void;
}) {
  return (
    <>
      <LinearGradient
        colors={[colors.onyx, colors.onyx]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.intro}
      >
        <View style={styles.contentWidth}>
          <Text style={styles.eyebrow}>PRESIDENTIAL XOTICZ · SACRAMENTO, CA</Text>
          <Text style={[styles.heroTitle, compact && styles.heroTitleCompact]}>
            Made for Every Story.
          </Text>
          <Text style={styles.heroDescription}>
            We started this brand because we believe great style shouldn&apos;t
            come with a compromise — not on quality, not on fit, and not on who
            it&apos;s made for.
          </Text>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={[colors.onyxRaised, colors.onyxRaised]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.story}
      >
        <View style={styles.contentWidth}>
          <Text style={styles.sectionEyebrow}>WHERE IT BEGAN</Text>
          <Text style={styles.sectionTitle}>Our Origin Story</Text>
          <View style={styles.storyCopy}>
            <Text style={styles.bodyText}>
              It started with a simple frustration: finding clothing that
              actually fit the way it was supposed to, printed with designs that
              didn&apos;t crack or fade after a few washes, made by a brand that
              felt like it was actually paying attention.
            </Text>
            <Text style={styles.bodyText}>
              So we built the brand we couldn&apos;t find. One that treats every
              print like it matters, because it does — it&apos;s going on
              something you&apos;ll wear again and again. One that fits real
              people, of every size, age, and background, instead of designing
              for just one type of customer. And one that&apos;s built on a
              simple idea: your clothing should feel like <Text style={styles.italic}>you</Text>,
              not like whatever happened to be on the rack.
            </Text>
            <Text style={styles.bodyText}>
              What began as a small idea has grown into a full custom printing
              and apparel business — but the reason we started hasn&apos;t
              changed. We&apos;re still here to make sure every piece we create
              feels personal, looks great, and lasts.
            </Text>
          </View>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={[colors.onyx, colors.onyx]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.mission}
      >
        <View style={styles.missionInner}>
          <Text style={styles.sectionEyebrowGold}>WHY WE&apos;RE HERE</Text>
          <Text style={[styles.missionTitle, compact && styles.missionTitleCompact]}>
            Our Mission
          </Text>
          <Text style={styles.missionText}>
            Our mission is to give everyone access to custom, high-quality
            apparel that reflects who they are — made with real craftsmanship,
            designed to last, and priced fairly, no matter who you are or where
            you&apos;re from.
          </Text>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={[colors.onyxRaised, colors.onyxRaised]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.values}
      >
        <View style={styles.contentWidth}>
          <Text style={styles.sectionEyebrow}>WHAT GUIDES EVERY ORDER</Text>
          <Text style={styles.sectionTitle}>Our Core Values</Text>
          <View style={[styles.valuesRow, compact && styles.valuesColumn]}>
            {coreValues.map((value, index) => (
              <View
                key={value.title}
                style={[styles.value, compact && styles.valueCompact]}
              >
                <Text style={styles.valueIndex}>0{index + 1}</Text>
                <Text style={styles.valueTitle}>{value.title}</Text>
                <Text style={styles.valueCopy}>{value.description}</Text>
              </View>
            ))}
          </View>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={[colors.onyx, colors.onyx]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.difference}
      >
        <View style={styles.differenceInner}>
          <Text style={styles.sectionEyebrowGold}>THE PRESIDENTIAL XOTICZ DIFFERENCE</Text>
          <Text style={[styles.differenceTitle, compact && styles.differenceTitleCompact]}>
            Quality that feels personal. Prices that feel fair.
          </Text>
          <Text style={styles.differenceText}>
            Most clothing brands pick one lane: mass-produced basics, or
            expensive custom work most people can&apos;t afford. We built
            something in between — premium DTF printing and custom apparel
            that&apos;s genuinely built to last, made accessible to real people
            at a fair price.
          </Text>
          <Text style={styles.differenceText}>
            We&apos;re not a print-on-demand shop rushing out low-effort designs,
            and we&apos;re not a luxury label pricing out everyday customers. We
            sit right in the middle: elevated quality, real customization, and
            a brand that was built to include everyone from day one — not as an
            afterthought, but as the whole point.
          </Text>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={[colors.onyx, colors.onyx]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.closing}
      >
        <View style={[styles.closingInner, compact && styles.closingCompact]}>
          <View style={styles.closingCopy}>
            <Text style={styles.sectionEyebrowGold}>MADE WITH CARE</Text>
            <Text style={[styles.closingTitle, compact && styles.closingTitleCompact]}>
              You&apos;re in Good Hands.
            </Text>
            <Text style={styles.closingText}>
              Every order — big or small, custom or off-the-rack — gets the same
              care, the same attention to quality, and the same promise: if
              it&apos;s got our name on it, it&apos;s made to last.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onExploreCollection}
            style={[styles.ctaButton, compact && styles.ctaButtonCompact]}
          >
            <Text style={styles.ctaText}>Explore Our Collection</Text>
            <Text aria-hidden style={styles.ctaArrow}>
              →
            </Text>
          </Pressable>
        </View>
      </LinearGradient>
    </>
  );
}

const styles = StyleSheet.create({
  contentWidth: { alignSelf: "center", maxWidth: 1080, width: "100%" },
  intro: { paddingHorizontal: 26, paddingVertical: 84 },
  eyebrow: { color: colors.gold, fontSize: 13, letterSpacing: 2.2, marginBottom: 20, fontFamily: fonts.body },
  heroTitle: {
    color: colors.ivory,
    fontFamily: fonts.heading,
    fontSize: 58,
    fontWeight: "700",
    lineHeight: 66,
  },
  heroTitleCompact: { fontSize: 42, lineHeight: 49 },
  heroDescription: { color: colors.ivoryMuted, fontSize: 16, lineHeight: 27, marginTop: 18, maxWidth: 700, fontFamily: fonts.body },
  story: { paddingHorizontal: 26, paddingVertical: 82 },
  sectionEyebrow: { color: colors.gold, fontSize: 13, letterSpacing: 2.2, marginBottom: 15, fontFamily: fonts.body },
  sectionTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 40, lineHeight: 48 },
  storyCopy: { marginTop: 24, maxWidth: 850 },
  bodyText: { color: colors.ivoryMuted, fontSize: 15, lineHeight: 26, marginBottom: 18, fontFamily: fonts.body },
  italic: { fontStyle: "italic" },
  mission: { paddingHorizontal: 26, paddingVertical: 76 },
  missionInner: { alignSelf: "center", maxWidth: 900, width: "100%" },
  sectionEyebrowGold: { color: colors.gold, fontSize: 13, letterSpacing: 2.2, marginBottom: 14, fontFamily: fonts.body },
  missionTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 42, lineHeight: 50 },
  missionTitleCompact: { fontSize: 36, lineHeight: 44 },
  missionText: { color: colors.ivoryMuted, fontSize: 16, lineHeight: 28, marginTop: 16, fontFamily: fonts.body },
  values: { paddingHorizontal: 26, paddingVertical: 82 },
  valuesRow: {
    borderTopColor: colors.line,
    borderTopWidth: 1,
    flexDirection: "row",
    marginTop: 35,
    paddingTop: 18,
  },
  valuesColumn: { flexDirection: "column" },
  value: { borderRightColor: colors.line, borderRightWidth: 1, flex: 1, paddingHorizontal: 22 },
  valueCompact: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    borderRightWidth: 0,
    paddingBottom: 22,
    paddingHorizontal: 0,
    paddingTop: 20,
  },
  valueIndex: { color: colors.gold, fontSize: 13, letterSpacing: 1, fontFamily: fonts.body },
  valueTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 23, lineHeight: 30, marginTop: 16 },
  valueCopy: { color: colors.ivoryMuted, fontSize: 13, lineHeight: 22, marginTop: 10, fontFamily: fonts.body },
  difference: { paddingHorizontal: 26, paddingVertical: 82 },
  differenceInner: { alignSelf: "center", maxWidth: 900, width: "100%" },
  differenceTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 40, lineHeight: 49, maxWidth: 700 },
  differenceTitleCompact: { fontSize: 34, lineHeight: 42 },
  differenceText: { color: colors.ivoryMuted, fontSize: 15, lineHeight: 26, marginTop: 18, fontFamily: fonts.body },
  closing: { paddingHorizontal: 26, paddingVertical: 68 },
  closingInner: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 1080,
    width: "100%",
  },
  closingCopy: { maxWidth: 670 },
  closingTitle: { color: colors.ivory, fontFamily: fonts.heading, fontWeight: "700", fontSize: 44, lineHeight: 54 },
  closingTitleCompact: { fontSize: 36, lineHeight: 44 },
  closingText: { color: colors.ivoryMuted, fontSize: 14, lineHeight: 24, marginTop: 12, fontFamily: fonts.body },
  ctaButton: {
    alignItems: "center",
    backgroundColor: colors.gold,
    borderRadius: radius.pill,
    flexDirection: "row",
    gap: 24,
    justifyContent: "space-between",
    marginLeft: 24,
    minHeight: 50,
    paddingHorizontal: 18,
  },
  ctaButtonCompact: { marginLeft: 0 },
  ctaText: { color: colors.onyx, fontSize: 15, fontWeight: "600", fontFamily: fonts.body },
  ctaArrow: { color: colors.onyx, fontSize: 14, fontFamily: fonts.body },
  closingCompact: { alignItems: "flex-start", flexDirection: "column", gap: 26 },
});