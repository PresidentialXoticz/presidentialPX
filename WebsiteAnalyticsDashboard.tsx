import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

type AnalyticsData = {
  days: number;
  retentionDays: number;
  summary: {
    sessions: number;
    page_views: number;
    form_starts: number;
    inquiries_submitted: number;
  };
  daily: { day: string; sessions: number; page_views: number; inquiries_submitted: number }[];
  pages: { page: string; page_views: number; sessions: number }[];
  actions: { event_type: string; action: string | null; events: number; sessions: number }[];
  sources: { source: string; sessions: number }[];
};

type Request = (path: string, init?: { method?: string; body?: unknown }) => Promise<Record<string, unknown>>;

const number = (value: number | undefined) => Number(value ?? 0).toLocaleString();
const humanize = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
const eventLabels: Record<string, string> = {
  cta_click: "Button click",
  navigation: "Menu",
  page_view: "Page view",
  form_start: "Form start",
  inquiry_submit: "Inquiry sent",
};
const eventLabel = (value: string) => eventLabels[value] ?? humanize(value);
const plural = (count: number | undefined, one: string, many: string) => `${number(count)} ${Number(count ?? 0) === 1 ? one : many}`;

export default function WebsiteAnalyticsDashboard({ request }: { request: Request }) {
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const load = async () => {
    setBusy(true);
    setNotice("");
    try {
      setData(await request(`/admin/website-analytics?days=${days}`) as unknown as AnalyticsData);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load website analytics.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load();
  }, [days]);

  const submittedRate = data?.summary.form_starts
    ? Math.round((data.summary.inquiries_submitted / data.summary.form_starts) * 100)
    : 0;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Website analytics</Text>
      <Text style={styles.help}>
        Opt-in, first-party measurements only. Sessions are temporary and anonymous; analytics records do not include names,
        email addresses, form text, uploaded files, full URLs, or IP addresses. Events are deleted after {data?.retentionDays ?? 90} days.
      </Text>
      <View style={styles.row}>
        {([7, 30, 90] as const).map((value) => (
          <Pressable key={value} accessibilityRole="button" onPress={() => setDays(value)}
            style={[styles.choice, days === value && styles.selected]}>
            <Text style={days === value ? styles.selectedText : styles.choiceText}>{value} days</Text>
          </Pressable>
        ))}
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void load()} style={styles.refresh}>
          <Text style={styles.refreshText}>{busy ? "Loading..." : "Refresh"}</Text>
        </Pressable>
      </View>
      {notice ? <Text accessibilityRole="alert" style={styles.error}>{notice}</Text> : null}
      {data ? (
        <>
          <View style={styles.metrics}>
            <Metric label="Sessions" value={number(data.summary.sessions)} />
            <Metric label="Page views" value={number(data.summary.page_views)} />
            <Metric label="Order form starts" value={number(data.summary.form_starts)} />
            <Metric label="Inquiries submitted" value={number(data.summary.inquiries_submitted)} />
            <Metric label="Form completion" value={`${submittedRate}%`} />
          </View>
          {!data.summary.sessions ? (
            <Text style={styles.help}>No opted-in visits recorded for this period yet. Visitors who decline analytics are not counted.</Text>
          ) : null}
          <Text style={styles.sectionTitle}>Pages viewed</Text>
          {data.pages.length ? data.pages.map((item) => (
            <View key={item.page} style={styles.listRow}>
              <Text style={styles.label}>{humanize(item.page)}</Text>
              <Text style={styles.value}>{number(item.page_views)} views · {number(item.sessions)} sessions</Text>
            </View>
          )) : <Text style={styles.help}>No page views recorded.</Text>}

          <Text style={styles.sectionTitle}>Navigation and calls to action</Text>
          {data.actions.length ? data.actions.map((item, index) => (
            <View key={`${item.event_type}-${item.action ?? "none"}-${index}`} style={styles.listRow}>
              <Text style={styles.label}>{eventLabel(item.event_type)} · {humanize(item.action ?? "other")}</Text>
              <Text style={styles.value}>{number(item.events)} events · {number(item.sessions)} sessions</Text>
            </View>
          )) : <Text style={styles.help}>No navigation or call-to-action activity recorded.</Text>}

          <Text style={styles.sectionTitle}>Referring domains</Text>
          {data.sources.length ? data.sources.map((item) => (
            <View key={item.source} style={styles.listRow}>
              <Text style={styles.label}>{item.source}</Text>
              <Text style={styles.value}>{number(item.sessions)} sessions</Text>
            </View>
          )) : <Text style={styles.help}>No referring-domain data recorded.</Text>}

          <Text style={styles.sectionTitle}>Daily activity</Text>
          {data.daily.length ? [...data.daily].reverse().map((item) => (
            <View key={item.day} style={styles.listRow}>
              <Text style={styles.label}>{item.day}</Text>
              <Text style={styles.value}>
                {plural(item.sessions, "session", "sessions")} · {plural(item.page_views, "view", "views")} · {plural(item.inquiries_submitted, "inquiry", "inquiries")}
              </Text>
            </View>
          )) : <Text style={styles.help}>No activity recorded for this period.</Text>}
        </>
      ) : null}
    </View>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

// Owner area: Brand Bible website standard (Onyx, gold, Ivory, Lora).
const styles = StyleSheet.create({
  card: { backgroundColor: colors.onyxRaised, borderColor: colors.line, borderRadius: radius.card, borderWidth: 1, padding: 20, gap: 12, width: "100%" },
  title: { fontSize: 24, fontWeight: "700", color: colors.gold, fontFamily: fonts.heading },
  help: { fontSize: 15, lineHeight: 22, color: colors.ivoryMuted, fontFamily: fonts.body },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  choice: { borderWidth: 1, borderColor: colors.gold, borderRadius: radius.pill, minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  selected: { backgroundColor: colors.gold, borderColor: colors.gold },
  choiceText: { color: colors.gold, fontWeight: "600", fontSize: 15, fontFamily: fonts.body },
  selectedText: { color: colors.onyx, fontWeight: "600", fontSize: 15, fontFamily: fonts.body },
  refresh: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.pill, minHeight: 44, justifyContent: "center", paddingHorizontal: 16 },
  refreshText: { color: colors.ivory, fontWeight: "600", fontSize: 15, fontFamily: fonts.body },
  error: { color: colors.error, fontSize: 15, lineHeight: 22, fontFamily: fonts.body },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  metric: { backgroundColor: colors.onyx, borderColor: colors.line, borderWidth: 1, borderRadius: radius.field, minWidth: 140, padding: 14, gap: 4 },
  metricValue: { color: colors.gold, fontSize: 26, fontWeight: "700", fontFamily: fonts.heading },
  metricLabel: { color: colors.ivoryMuted, fontSize: 14, fontFamily: fonts.body },
  sectionTitle: { color: colors.gold, fontSize: 18, fontWeight: "700", marginTop: 10, fontFamily: fonts.heading },
  listRow: { borderBottomColor: colors.line, borderBottomWidth: 1, flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8, paddingVertical: 10 },
  label: { color: colors.ivory, fontWeight: "600", fontSize: 15, fontFamily: fonts.body },
  value: { color: colors.ivoryMuted, fontSize: 15, fontFamily: fonts.body },
});
