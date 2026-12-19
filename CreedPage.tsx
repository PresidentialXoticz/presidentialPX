import { LinearGradient } from "expo-linear-gradient";
import { useEffect } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, goldGradient, loadBrandFonts, radius, type } from "./theme";

const pLeafLogo = require("./p-leaf-gold.png");

const principles = [
  "The customer is our reason for being here.",
  "It takes months to find a customer; seconds to lose one.",
  "Always be courteous and polite during each customer contact.",
  "Always do more than is expected when you handle a customer’s problem.",
  "Never promise more than we can deliver.",
  "Continually look for ways to improve quality and add value to the products our customers purchase.",
] as const;

export default function CreedPage({
  compact,
  onStartOrder,
}: {
  compact: boolean;
  onStartOrder: () => void;
}) {
  useEffect(loadBrandFonts, []);

  return (
    <View style={[styles.page, compact && styles.pageCompact]}>
      <View style={styles.contentWidth}>
        <View style={styles.intro}>
          <View style={[styles.sealOuter, compact && styles.sealOuterCompact]}>
            <View style={styles.sealInner}>
              <Image
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                resizeMode="contain"
                source={pLeafLogo}
                style={[styles.logo, compact && styles.logoCompact]}
              />
            </View>
          </View>
          <Text style={[styles.wordmark, compact && styles.wordmarkCompact]}>PRESIDENTIAL XOTICZ</Text>
          <Text accessibilityRole="header" aria-level={1} style={[styles.title, compact && styles.titleCompact]}>
            Customer Creed
          </Text>
          <Text style={styles.subtitle}>The standard we hold</Text>
          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <View style={styles.dividerDiamond} />
            <View style={styles.dividerLine} />
          </View>
        </View>

        <View style={[styles.card, compact && styles.cardCompact]}>
          {principles.map((principle, index) => (
            <View
              key={principle}
              style={[styles.principle, index === principles.length - 1 && styles.principleLast]}
            >
              <Text aria-hidden style={[styles.number, compact && styles.numberCompact]}>
                {String(index + 1).padStart(2, "0")}
              </Text>
              <Text style={[styles.principleText, compact && styles.principleTextCompact]}>{principle}</Text>
            </View>
          ))}
        </View>

        <View style={styles.closing}>
          <Text style={[styles.closingText, compact && styles.closingTextCompact]}>
            {compact ? "EVERY ORDER.\nEVERY CUSTOMER.\nEVERY TIME." : "EVERY ORDER. EVERY CUSTOMER. EVERY TIME."}
          </Text>
          <Pressable accessibilityRole="button" onPress={onStartOrder} style={styles.orderButton}>
            <LinearGradient
              colors={goldGradient}
              end={{ x: 0, y: 1 }}
              start={{ x: 0, y: 0 }}
              style={styles.orderFill}
            >
              <Text style={styles.orderButtonText}>Start a Custom Order</Text>
              <Text aria-hidden style={styles.orderArrow}>→</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.onyx, paddingBottom: 72, paddingHorizontal: 24, paddingTop: 56 },
  pageCompact: { paddingBottom: 56, paddingHorizontal: 16, paddingTop: 40 },
  contentWidth: { alignSelf: "center", maxWidth: 760, width: "100%" },
  intro: { alignItems: "center", marginBottom: 32 },
  sealOuter: {
    alignItems: "center",
    borderColor: colors.gold,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    height: 132,
    justifyContent: "center",
    padding: 5,
    width: 132,
  },
  sealOuterCompact: { height: 112, width: 112 },
  sealInner: {
    alignItems: "center",
    borderColor: colors.brass,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: "100%",
    justifyContent: "center",
    width: "100%",
  },
  // Optical centering: the P leaf's weight (bowl and leaves) sits high and left
  // of its outline, so it is nudged about halfway from its outline's center
  // toward its visual center. Owner-reviewed (option B).
  logo: { height: 80, transform: [{ translateX: 1.8 }, { translateY: 4.4 }], width: 64 },
  logoCompact: { height: 66, transform: [{ translateX: 1.5 }, { translateY: 3.6 }], width: 53 },
  wordmark: {
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: 3,
    marginTop: 20,
    textAlign: "center",
  },
  wordmarkCompact: { fontSize: 16, letterSpacing: 2 },
  title: {
    color: colors.ivory,
    fontFamily: fonts.heading,
    fontSize: type.title + 6,
    fontWeight: "700",
    lineHeight: 60,
    marginTop: 14,
    textAlign: "center",
  },
  titleCompact: { fontSize: type.titleCompact + 4, lineHeight: 46, marginTop: 10 },
  subtitle: {
    color: colors.gold,
    fontFamily: fonts.body,
    fontSize: 18,
    fontStyle: "italic",
    fontWeight: "500",
    marginTop: 8,
    textAlign: "center",
  },
  divider: { alignItems: "center", flexDirection: "row", marginTop: 22, width: 200 },
  dividerLine: { backgroundColor: colors.brass, flexGrow: 1, height: 1 },
  dividerDiamond: {
    backgroundColor: colors.gold,
    height: 8,
    marginHorizontal: 10,
    transform: [{ rotate: "45deg" }],
    width: 8,
  },
  card: {
    backgroundColor: colors.onyxRaised,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    paddingHorizontal: 36,
    paddingVertical: 12,
  },
  cardCompact: { paddingHorizontal: 20, paddingVertical: 6 },
  principle: {
    alignItems: "flex-start",
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    flexDirection: "row",
    paddingVertical: 22,
  },
  principleLast: { borderBottomWidth: 0 },
  number: {
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: 24,
    fontWeight: "700",
    lineHeight: 32,
    width: 56,
  },
  numberCompact: { fontSize: 20, lineHeight: 29, width: 44 },
  // Only the text shares the row's width; the row itself keeps its natural height.
  principleText: {
    color: colors.ivory,
    flexBasis: 0,
    flexGrow: 1,
    fontFamily: fonts.body,
    fontSize: 20,
    lineHeight: 32,
    minWidth: 0,
  },
  principleTextCompact: { fontSize: 18, lineHeight: 29 },
  closing: { alignItems: "center", marginTop: 40 },
  closingText: {
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 2.5,
    lineHeight: 26,
    textAlign: "center",
  },
  closingTextCompact: { fontSize: 15, letterSpacing: 2.5, lineHeight: 28 },
  orderButton: { borderRadius: radius.pill, marginTop: 24, overflow: "hidden" },
  orderFill: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 30,
  },
  orderButtonText: { color: colors.onyx, fontFamily: fonts.body, fontSize: 17, fontWeight: "600" },
  orderArrow: { color: colors.onyx, fontFamily: fonts.body, fontSize: 18, lineHeight: 22, marginLeft: 12 },
});
