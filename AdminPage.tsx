import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

type Field = { key: string; group: string; label: string; maxLength: number; value: string };
type Proposal = {
  message: string;
  errors: string[];
  changes: { key: string; value: string; label: string; before: string }[];
};

export default function AdminPage({ backendUrl }: { backendUrl: string }) {
  const [token, setToken] = useState("");
  const [fields, setFields] = useState<Field[] | null>(null);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const call = useCallback(
    async (path: string, body?: unknown) => {
      const response = await fetch(`${backendUrl}${path}`, {
        method: body === undefined && !path.endsWith("/undo") ? "GET" : "POST",
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
      if (!response.ok) {
        throw new Error(
          response.status === 401
            ? "That access key was not accepted."
            : typeof data.error === "string" ? data.error : "Something went wrong. Please try again.",
        );
      }
      return data;
    },
    [backendUrl, token],
  );

  const load = useCallback(async () => {
    const data = await call("/admin/site-content");
    setFields(data.fields as Field[]);
    setAiAvailable(Boolean(data.aiAvailable));
    setEdits({});
  }, [call]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setNotice("");
    try {
      await task();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (typeof document !== "undefined") document.title = "Owner tools | Presidential Xoticz";
  }, []);

  if (!fields) {
    return (
      <View style={styles.page}>
        <View style={styles.card}>
          <Text style={styles.title}>Owner tools</Text>
          <Text style={styles.help}>Enter your access key to change the wording on your website.</Text>
          <TextInput
            accessibilityLabel="Access key"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setToken}
            onSubmitEditing={() => run(load)}
            placeholder="Access key"
            secureTextEntry
            style={styles.input}
            value={token}
          />
          <Pressable
            accessibilityRole="button"
            disabled={busy || !token.trim()}
            onPress={() => run(load)}
            style={[styles.button, (busy || !token.trim()) && styles.disabled]}
          >
            <Text style={styles.buttonText}>{busy ? "Checking..." : "Sign in"}</Text>
          </Pressable>
          {notice ? <Text style={styles.error}>{notice}</Text> : null}
        </View>
      </View>
    );
  }

  const apply = (changes: { key: string; value: string }[], success: string) =>
    run(async () => {
      await call("/admin/site-content/apply", { changes });
      await load();
      setProposal(null);
      setPrompt("");
      setNotice(success);
    });

  const pendingEdits = Object.entries(edits)
    .filter(([key, value]) => value !== fields.find((field) => field.key === key)?.value)
    .map(([key, value]) => ({ key, value }));
  const groups = [...new Set(fields.map((field) => field.group))];

  return (
    <View style={styles.page}>
      <View style={styles.card}>
        <Text style={styles.title}>Change your website</Text>
        <Text style={styles.help}>
          Describe what you want, for example: &quot;Change the main headline to Spring Sale starts now.&quot;
          You will see a preview before anything goes live.
        </Text>
        {aiAvailable ? (
          <>
            <TextInput
              accessibilityLabel="What would you like to change?"
              maxLength={1000}
              multiline
              onChangeText={setPrompt}
              placeholder="What would you like to change?"
              style={[styles.input, styles.promptInput]}
              value={prompt}
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy || prompt.trim().length < 3}
              onPress={() => run(async () => {
                setProposal((await call("/admin/site-content/propose", { prompt })) as unknown as Proposal);
              })}
              style={[styles.button, (busy || prompt.trim().length < 3) && styles.disabled]}
            >
              <Text style={styles.buttonText}>{busy ? "Working..." : "Preview my change"}</Text>
            </Pressable>
          </>
        ) : (
          <Text style={styles.help}>Typing requests is not turned on yet. You can still edit the boxes below.</Text>
        )}

        {proposal ? (
          <View style={styles.preview}>
            {proposal.message ? <Text style={styles.help}>{proposal.message}</Text> : null}
            {proposal.errors.map((error) => <Text key={error} style={styles.error}>{error}</Text>)}
            {proposal.changes.map((change) => (
              <View key={change.key} style={styles.change}>
                <Text style={styles.label}>{change.label}</Text>
                <Text style={styles.before}>Now: {change.before}</Text>
                <Text style={styles.after}>New: {change.value}</Text>
              </View>
            ))}
            {proposal.changes.length ? (
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => apply(proposal.changes.map(({ key, value }) => ({ key, value })), "Published. Your website now shows the change.")}
                  style={[styles.button, busy && styles.disabled]}
                >
                  <Text style={styles.buttonText}>Publish</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setProposal(null)} style={styles.secondary}>
                  <Text style={styles.secondaryText}>Cancel</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        {notice ? <Text style={notice.startsWith("Published") || notice.startsWith("Undone") ? styles.success : styles.error}>{notice}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => run(async () => {
            await call("/admin/site-content/undo");
            await load();
            setNotice("Undone. Your last change was removed.");
          })}
          style={styles.secondary}
        >
          <Text style={styles.secondaryText}>Undo my last published change</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Edit wording directly</Text>
        {groups.map((group) => (
          <View key={group} style={styles.group}>
            <Text style={styles.groupTitle}>{group}</Text>
            {fields.filter((field) => field.group === group).map((field) => (
              <View key={field.key} style={styles.field}>
                <Text style={styles.label}>{field.label}</Text>
                <TextInput
                  maxLength={field.maxLength}
                  multiline={field.maxLength > 100}
                  onChangeText={(value) => setEdits((current) => ({ ...current, [field.key]: value }))}
                  style={styles.input}
                  value={edits[field.key] ?? field.value}
                />
              </View>
            ))}
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          disabled={busy || !pendingEdits.length}
          onPress={() => apply(pendingEdits, "Published. Your website now shows the change.")}
          style={[styles.button, (busy || !pendingEdits.length) && styles.disabled]}
        >
          <Text style={styles.buttonText}>{pendingEdits.length ? `Publish ${pendingEdits.length} edit(s)` : "No edits yet"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: "#f4f1e9", padding: 16, gap: 16, minHeight: 600, alignItems: "center" },
  card: { backgroundColor: "#ffffff", borderRadius: 12, padding: 20, gap: 12, width: "100%", maxWidth: 760 },
  title: { fontSize: 24, fontWeight: "700", color: "#111b21" },
  help: { fontSize: 16, lineHeight: 24, color: "#33414a" },
  input: { borderWidth: 1, borderColor: "#9aa7ad", borderRadius: 8, padding: 12, fontSize: 16, color: "#111b21", backgroundColor: "#fff" },
  promptInput: { minHeight: 96, textAlignVertical: "top" },
  button: { backgroundColor: "#173a37", borderRadius: 8, paddingVertical: 14, paddingHorizontal: 20, alignItems: "center" },
  buttonText: { color: "#ffffff", fontSize: 16, fontWeight: "700" },
  secondary: { borderWidth: 1, borderColor: "#173a37", borderRadius: 8, paddingVertical: 12, paddingHorizontal: 20, alignItems: "center" },
  secondaryText: { color: "#173a37", fontSize: 16, fontWeight: "600" },
  disabled: { opacity: 0.5 },
  error: { color: "#a01818", fontSize: 15, lineHeight: 22 },
  success: { color: "#146c2e", fontSize: 15, lineHeight: 22, fontWeight: "600" },
  preview: { gap: 10, borderTopWidth: 1, borderTopColor: "#d7dcde", paddingTop: 12 },
  change: { gap: 4, backgroundColor: "#f4f1e9", borderRadius: 8, padding: 12 },
  before: { color: "#5b676e", fontSize: 15 },
  after: { color: "#111b21", fontSize: 16, fontWeight: "600" },
  row: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  group: { gap: 10, marginTop: 8 },
  groupTitle: { fontSize: 18, fontWeight: "700", color: "#173a37" },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: "600", color: "#33414a" },
});
