import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, fonts, radius } from "./theme";

type Activity = {
  kind: "email" | "inquiry";
  id: string;
  received_at: string;
  customer_email: string;
  title: string;
  category: string;
  details: Record<string, unknown>;
};

type Request = (path: string, init?: { method?: string; body?: unknown }) => Promise<Record<string, unknown>>;

const categories = [
  ["all", "All categories"],
  ["customer_inquiry", "Customer inquiry"],
  ["owner_attention", "Owner attention"],
  ["financial", "Financial"],
  ["promotional", "Promotional"],
  ["suspected_spam", "Suspected spam"],
  ["uncertain", "Uncertain"],
  ["unclassified", "Unclassified"],
] as const;

const label = (value: string) => categories.find(([key]) => key === value)?.[1] ?? value.replace(/_/g, " ");

export default function CustomerDashboard({ request }: { request: Request }) {
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<"all" | "email" | "inquiry">("all");
  const [category, setCategory] = useState("all");
  const [offset, setOffset] = useState(0);
  const [items, setItems] = useState<Activity[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = async (nextOffset: number) => {
    setBusy(true);
    setNotice("");
    try {
      const params = new URLSearchParams({ search, kind, category, offset: String(nextOffset) });
      const data = await request(`/admin/customer-activity?${params.toString()}`);
      setItems(data.items as Activity[]);
      setHasMore(Boolean(data.hasMore));
      setOffset(nextOffset);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load customer activity.");
    } finally {
      setBusy(false);
    }
  };

  const correct = async (item: Activity, value: string) => {
    setBusy(true);
    setNotice("");
    try {
      await request(`/admin/email/${item.id}/classification`, { method: "POST", body: { category: value } });
      setNotice("Classification saved. It does not send an alert or create a draft.");
      setItems((current) => current?.map((row) => row.id === item.id && row.kind === "email"
        ? { ...row, category: value, details: { ...row.details, correctedAt: new Date().toISOString() } }
        : row) ?? null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save classification.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Customer activity</Text>
      <Text style={styles.help}>Search website inquiries and incoming email. Classifications are for review; no Gmail messages are deleted.</Text>
      <TextInput accessibilityLabel="Search customer activity" value={search} onChangeText={(value) => { setSearch(value); setItems(null); }}
        placeholder="Search name, email, subject or message" placeholderTextColor={colors.mute} style={styles.input} />
      <Text style={styles.label}>Source</Text>
      <View style={styles.row}>
        {(["all", "email", "inquiry"] as const).map((value) => (
          <Pressable key={value} accessibilityRole="button" onPress={() => { setKind(value); setItems(null); }}
            style={[styles.choice, kind === value && styles.selected]}>
            <Text style={styles.text}>{value === "all" ? "All" : value === "email" ? "Email" : "Website inquiries"}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Email category</Text>
      <View style={styles.row}>
        {categories.map(([value, name]) => (
          <Pressable key={value} accessibilityRole="button" onPress={() => { setCategory(value); setItems(null); }}
            style={[styles.choice, category === value && styles.selected]}><Text style={styles.text}>{name}</Text></Pressable>
        ))}
      </View>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void load(0)} style={styles.button}>
        <Text style={styles.buttonText}>{busy ? "Loading..." : "Search / refresh"}</Text>
      </Pressable>
      {notice ? <Text accessibilityRole="alert" style={styles.help}>{notice}</Text> : null}
      {items && !items.length ? <Text style={styles.help}>No matching activity found.</Text> : null}
      {items?.map((item) => (
        <View key={`${item.kind}-${item.id}`} style={styles.item}>
          <Text style={styles.label}>{item.title}</Text>
          <Text style={styles.text}>{item.customer_email} · {new Date(item.received_at).toLocaleString()}</Text>
          <Text style={styles.text}>{item.kind === "email" ? `Email: ${label(item.category)}` : "Website inquiry"}</Text>
          {Object.entries(item.details).filter(([, value]) => value !== null && value !== "").map(([key, value]) => (
            <Text key={key} selectable style={styles.text}>{key === "classificationReason" ? "Original classification reason" : key}: {String(value)}</Text>
          ))}
          {item.kind === "email" ? (
            <>
              <Text style={styles.help}>Correct category (does not reprocess this email):</Text>
              <View style={styles.row}>
                {categories.filter(([value]) => value !== "all" && value !== "unclassified").map(([value, name]) => (
                  <Pressable key={value} accessibilityRole="button" disabled={busy} onPress={() => void correct(item, value)}
                    style={[styles.choice, item.category === value && styles.selected]}><Text style={styles.text}>{name}</Text></Pressable>
                ))}
              </View>
            </>
          ) : null}
        </View>
      ))}
      {items ? <View style={styles.row}>
        <Pressable accessibilityRole="button" disabled={busy || offset === 0} onPress={() => void load(Math.max(0, offset - 50))} style={styles.choice}><Text style={styles.text}>Previous</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy || !hasMore} onPress={() => void load(offset + 50)} style={styles.choice}><Text style={styles.text}>Next</Text></Pressable>
      </View> : null}
    </View>
  );
}

// Owner area: Brand Bible website standard (Onyx, gold, Ivory, Lora).
const styles = StyleSheet.create({
  card: { backgroundColor: colors.onyxRaised, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, padding: 20, gap: 12, width: "100%" },
  title: { fontSize: 24, fontWeight: "700", color: colors.gold, fontFamily: fonts.heading },
  help: { fontSize: 15, lineHeight: 22, color: colors.ivoryMuted, fontFamily: fonts.body },
  text: { fontSize: 15, lineHeight: 22, color: colors.ivory, fontFamily: fonts.body },
  label: { fontSize: 16, fontWeight: "700", color: colors.gold, fontFamily: fonts.body },
  input: { backgroundColor: colors.field, borderWidth: 1, borderColor: colors.line, borderRadius: radius.field, color: colors.ivory, fontFamily: fonts.body, padding: 12, fontSize: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, minHeight: 44, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 8 },
  selected: { backgroundColor: "rgba(232, 185, 47, 0.16)", borderColor: colors.gold },
  button: { backgroundColor: colors.gold, borderRadius: radius.pill, minHeight: 48, justifyContent: "center", padding: 14, alignItems: "center" },
  buttonText: { color: colors.onyx, fontWeight: "700", fontSize: 16, fontFamily: fonts.body },
  item: { backgroundColor: colors.onyx, borderColor: colors.line, borderWidth: 1, borderRadius: radius.field, padding: 14, gap: 8 },
});
