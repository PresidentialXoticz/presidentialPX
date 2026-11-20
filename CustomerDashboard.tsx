import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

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
        placeholder="Search name, email, subject or message" style={styles.input} />
      <Text style={styles.label}>Source</Text>
      <View style={styles.row}>
        {(["all", "email", "inquiry"] as const).map((value) => (
          <Pressable key={value} accessibilityRole="button" onPress={() => { setKind(value); setItems(null); }}
            style={[styles.choice, kind === value && styles.selected]}>
            <Text>{value === "all" ? "All" : value === "email" ? "Email" : "Website inquiries"}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.label}>Email category</Text>
      <View style={styles.row}>
        {categories.map(([value, name]) => (
          <Pressable key={value} accessibilityRole="button" onPress={() => { setCategory(value); setItems(null); }}
            style={[styles.choice, category === value && styles.selected]}><Text>{name}</Text></Pressable>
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
          <Text>{item.customer_email} · {new Date(item.received_at).toLocaleString()}</Text>
          <Text>{item.kind === "email" ? `Email: ${label(item.category)}` : "Website inquiry"}</Text>
          {Object.entries(item.details).filter(([, value]) => value !== null && value !== "").map(([key, value]) => (
            <Text key={key} selectable>{key === "classificationReason" ? "Original classification reason" : key}: {String(value)}</Text>
          ))}
          {item.kind === "email" ? (
            <>
              <Text style={styles.help}>Correct category (does not reprocess this email):</Text>
              <View style={styles.row}>
                {categories.filter(([value]) => value !== "all" && value !== "unclassified").map(([value, name]) => (
                  <Pressable key={value} accessibilityRole="button" disabled={busy} onPress={() => void correct(item, value)}
                    style={[styles.choice, item.category === value && styles.selected]}><Text>{name}</Text></Pressable>
                ))}
              </View>
            </>
          ) : null}
        </View>
      ))}
      {items ? <View style={styles.row}>
        <Pressable accessibilityRole="button" disabled={busy || offset === 0} onPress={() => void load(Math.max(0, offset - 50))} style={styles.choice}><Text>Previous</Text></Pressable>
        <Pressable accessibilityRole="button" disabled={busy || !hasMore} onPress={() => void load(offset + 50)} style={styles.choice}><Text>Next</Text></Pressable>
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 20, gap: 12, width: "100%" },
  title: { fontSize: 24, fontWeight: "700", color: "#111b21" },
  help: { fontSize: 15, lineHeight: 22, color: "#33414a" },
  label: { fontSize: 16, fontWeight: "700", color: "#173a37" },
  input: { borderWidth: 1, borderColor: "#9aa7ad", borderRadius: 8, padding: 12, fontSize: 16 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choice: { borderWidth: 1, borderColor: "#9aa7ad", borderRadius: 8, padding: 10 },
  selected: { backgroundColor: "#cce4dc", borderColor: "#173a37" },
  button: { backgroundColor: "#173a37", borderRadius: 8, padding: 14, alignItems: "center" },
  buttonText: { color: "#fff", fontWeight: "700" },
  item: { backgroundColor: "#f4f1e9", borderRadius: 8, padding: 14, gap: 8 },
});
