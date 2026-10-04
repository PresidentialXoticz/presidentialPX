import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";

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
  return (
    <LinearGradient
      colors={["#f5edda", "#efe5ce", "#f8f2e4"]}
      end={{ x: 1, y: 1 }}
      start={{ x: 0, y: 0 }}
      style={styles.page}
    >
      <View style={styles.paper}>
        <View style={styles.topRule} />
        <View style={[styles.intro, compact && styles.introCompact]}>
          <View style={styles.seal}>
            <View style={styles.sealInner}>
              <Text style={styles.monogram}>PX</Text>
              <Text style={styles.sealCaption}>PRESIDENTIAL XOTICZ</Text>
            </View>
          </View>
          <Text accessibilityRole="header" aria-level={1} style={[styles.title, compact && styles.titleCompact]}>
            Customer Creed
          </Text>
          <Text style={styles.subtitle}>THE STANDARD WE HOLD</Text>
        </View>

        <View style={styles.principles}>
          {principles.map((principle, index) => (
            <View key={principle} style={styles.principle}>
              <View style={styles.marker}>
                <Text style={styles.markerText}>0{index + 1}</Text>
              </View>
              <Text
                accessibilityRole="text"
                style={[styles.principleText, index % 2 === 0 && styles.principleTextAccent]}
              >
                {principle}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.closing}>
          <Text style={styles.closingText}>EVERY ORDER. EVERY CUSTOMER. EVERY TIME.</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onStartOrder}
            style={styles.orderButton}
          >
            <Text style={styles.orderButtonText}>Start a Custom Order</Text>
            <Text aria-hidden style={styles.orderArrow}>- &gt;</Text>
          </Pressable>
        </View>
        <View style={styles.bottomRule} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 22, paddingVertical: 48 },
  paper: {
    alignSelf: "center",
    maxWidth: 880,
    paddingHorizontal: 34,
    paddingVertical: 32,
    width: "100%",
  },
  topRule: { backgroundColor: "#9a2937", height: 3, width: "100%" },
  intro: { alignItems: "center", paddingBottom: 30, paddingTop: 35 },
  introCompact: { paddingBottom: 19, paddingTop: 26 },
  seal: {
    alignItems: "center",
    borderColor: "#9a2937",
    borderRadius: 64,
    borderWidth: 1,
    height: 112,
    justifyContent: "center",
    padding: 5,
    width: 112,
  },
  sealInner: {
    alignItems: "center",
    borderColor: "#b0904f",
    borderRadius: 56,
    borderWidth: 1,
    height: "100%",
    justifyContent: "center",
    width: "100%",
  },
  monogram: { color: "#182c47", fontFamily: "Georgia", fontSize: 37, fontWeight: "700" },
  sealCaption: { color: "#7a2631", fontSize: 6, letterSpacing: 1, marginTop: 3 },
  title: {
    color: "#7a2631",
    fontFamily: "Georgia",
    fontSize: 58,
    fontWeight: "700",
    lineHeight: 68,
    marginTop: 21,
    textAlign: "center",
  },
  titleCompact: { fontSize: 42, lineHeight: 50, marginTop: 16 },
  subtitle: { color: "#182c47", fontSize: 10, letterSpacing: 2.5, marginTop: 8 },
  principles: { alignSelf: "center", maxWidth: 680, width: "100%" },
  principle: {
    alignItems: "center",
    borderBottomColor: "#d3c5a8",
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 18,
    paddingVertical: 20,
  },
  marker: {
    alignItems: "center",
    backgroundColor: "#182c47",
    borderColor: "#9a2937",
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    width: 42,
  },
  markerText: { color: "#f5edda", fontFamily: "Georgia", fontSize: 13, fontWeight: "700" },
  principleText: {
    color: "#182c47",
    flex: 1,
    fontFamily: "Georgia",
    fontSize: 20,
    lineHeight: 29,
  },
  principleTextAccent: { color: "#7a2631" },
  closing: { alignItems: "center", paddingBottom: 25, paddingTop: 29 },
  closingText: { color: "#7a2631", fontSize: 9, letterSpacing: 1.7, textAlign: "center" },
  orderButton: {
    alignItems: "center",
    backgroundColor: "#182c47",
    flexDirection: "row",
    gap: 20,
    justifyContent: "space-between",
    marginTop: 20,
    minHeight: 48,
    paddingHorizontal: 20,
  },
  orderButtonText: { color: "#f5edda", fontSize: 12, fontWeight: "600" },
  orderArrow: { color: "#d9bb76", fontSize: 14 },
  bottomRule: { backgroundColor: "#9a2937", height: 3, width: "100%" },
});