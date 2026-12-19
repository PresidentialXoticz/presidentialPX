import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

// The optional-analytics consent prompt. Styled to the Brand Bible website
// standard (Onyx, gold, Ivory, Lora). Accept and Decline are the same size so
// neither choice is pushed.
export default function PrivacyChoicesPrompt({
  onAccept,
  onDecline,
  onOpenPolicy,
}: {
  onAccept: () => void;
  onDecline: () => void;
  onOpenPolicy: () => void;
}) {
  return (
    <View accessibilityRole="summary" style={styles.prompt}>
      <Text style={styles.title}>Your privacy choices</Text>
      <Text style={styles.text}>
        Optional analytics help us understand which pages and order actions are useful. If you accept, we collect anonymous,
        temporary session activity and a referring domain. We do not collect form contents, contact details, uploaded files,
        full URLs, or IP addresses in analytics records. Events are deleted after 90 days. You can decline or change your choice later.
      </Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onAccept} style={[styles.choice, styles.accept]}>
          <Text style={styles.acceptText}>Accept analytics</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDecline} style={styles.choice}>
          <Text style={styles.declineText}>Decline</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={onOpenPolicy} style={styles.policy}>
          <Text style={styles.policyText}>Privacy policy</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  prompt: {
    backgroundColor: colors.onyxRaised,
    borderColor: colors.gold,
    borderRadius: radius.card,
    borderWidth: 1,
    bottom: 12,
    elevation: 8,
    left: 12,
    marginHorizontal: "auto",
    maxWidth: 720,
    padding: 20,
    position: "absolute",
    right: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    zIndex: 10,
  },
  title: { color: colors.gold, fontFamily: fonts.heading, fontSize: 19, fontWeight: "700" },
  text: { color: colors.ivory, fontFamily: fonts.body, fontSize: 15, lineHeight: 23, marginTop: 8 },
  actions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 14 },
  choice: {
    alignItems: "center",
    borderColor: colors.gold,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    width: 170,
    paddingHorizontal: 20,
  },
  accept: { backgroundColor: colors.gold },
  acceptText: { color: colors.onyx, fontFamily: fonts.body, fontSize: 15, fontWeight: "600" },
  declineText: { color: colors.gold, fontFamily: fonts.body, fontSize: 15, fontWeight: "600" },
  policy: { justifyContent: "center", minHeight: 44 },
  policyText: { color: colors.gold, fontFamily: fonts.body, fontSize: 15, textDecorationLine: "underline" },
});
