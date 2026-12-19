import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { colors, fonts, radius } from "./theme";
import type { SiteImage } from "./SiteText";
import CustomerDashboard from "./CustomerDashboard";
import WebsiteAnalyticsDashboard from "./WebsiteAnalyticsDashboard";

type Field = { key: string; group: string; label: string; maxLength: number; value: string };
type Proposal = {
  message: string;
  errors: string[];
  changes: { key: string; value: string; label: string; before: string }[];
  removals: SiteImage[];
};

const pickImageFile = () =>
  new Promise<File | null>((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = () => resolve(input.files?.[0] ?? null);
    input.oncancel = () => resolve(null);
    input.click();
  });

export default function AdminPage({ backendUrl }: { backendUrl: string }) {
  const { width } = useWindowDimensions();
  const wide = width >= 1000;
  const [token, setToken] = useState("");
  const [fields, setFields] = useState<Field[] | null>(null);
  const [images, setImages] = useState<SiteImage[]>([]);
  const [galleryLimit, setGalleryLimit] = useState(12);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [caption, setCaption] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [section, setSection] = useState<"website" | "customers" | "analytics">("website");
  const [frameKey, setFrameKey] = useState(0);
  const frame = useRef<HTMLIFrameElement | null>(null);
  const siteUrl = typeof window === "undefined" ? "/" : `${window.location.origin}/`;

  const request = useCallback(
    async (path: string, init: { method?: string; body?: unknown; form?: FormData } = {}) => {
      const response = await fetch(`${backendUrl}${path}`, {
        method: init.method ?? "GET",
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: init.form ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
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
    const data = await request("/admin/site-content");
    setFields(data.fields as Field[]);
    setImages(data.images as SiteImage[]);
    setGalleryLimit(Number(data.galleryLimit) || 12);
    setAiAvailable(Boolean(data.aiAvailable));
    setEdits({});
  }, [request]);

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

  const pendingEdits = useMemo(
    () => Object.entries(edits)
      .filter(([key, value]) => value !== fields?.find((field) => field.key === key)?.value)
      .map(([key, value]) => ({ key, value })),
    [edits, fields],
  );

  // Unpublished edits and the suggested change are shown live in the preview before anything is published.
  const previewOverrides = useMemo(() => {
    const overrides: Record<string, string> = {};
    for (const edit of pendingEdits) if (edit.value.trim()) overrides[edit.key] = edit.value;
    for (const change of proposal?.changes ?? []) overrides[change.key] = change.value;
    return overrides;
  }, [pendingEdits, proposal]);

  const sendPreview = useCallback(() => {
    frame.current?.contentWindow?.postMessage(
      { type: "px-site-preview", overrides: previewOverrides },
      window.location.origin,
    );
  }, [previewOverrides]);

  useEffect(() => {
    sendPreview();
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === "px-site-preview-ready") sendPreview();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [sendPreview, frameKey, tab, fields]);

  if (!fields) {
    return (
      <View style={styles.page}>
        <View style={styles.card}>
          <Text style={styles.title}>Owner tools</Text>
          <Text style={styles.help}>Enter your access key to change the wording and photos on your website.</Text>
          <TextInput
            accessibilityLabel="Access key"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setToken}
            onSubmitEditing={() => run(load)}
            placeholder="Access key" placeholderTextColor={colors.mute}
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

  const refresh = async (message: string) => {
    await load();
    setFrameKey((key) => key + 1);
    setProposal(null);
    setPrompt("");
    setNotice(message);
  };

  const apply = (body: { changes: { key: string; value: string }[]; removeImageIds?: string[] }) =>
    run(async () => {
      await request("/admin/site-content/apply", { method: "POST", body });
      await refresh("Published. Your website now shows the change.");
    });

  const upload = (slot: "hero" | "gallery") =>
    run(async () => {
      const file = await pickImageFile();
      if (!file) return;
      const form = new FormData();
      form.append("slot", slot);
      form.append("alt", caption);
      form.append("image", file);
      await request("/admin/site-images", { method: "POST", form });
      setCaption("");
      await refresh(slot === "hero" ? "Published. Your main picture was replaced." : "Published. The photo was added to your gallery.");
    });

  const removeImage = (image: SiteImage) => {
    if (typeof window !== "undefined" && !window.confirm("Remove this photo from your website?")) return;
    void run(async () => {
      await request(`/admin/site-images/${image.id}/remove`, { method: "POST" });
      await refresh(image.slot === "hero" ? "Published. The original main picture is back." : "Published. The photo was removed.");
    });
  };

  const groups = [...new Set(fields.map((field) => field.group))];
  const hero = images.find((image) => image.slot === "hero");
  const gallery = images.filter((image) => image.slot === "gallery");
  const succeeded = notice.startsWith("Published") || notice.startsWith("Undone");
  const proposalHasWork = Boolean(proposal?.changes.length || proposal?.removals.length);

  const controls = (
    <View style={styles.column}>
      <View style={styles.card}>
        <Text style={styles.title}>Change your website</Text>
        <Text style={styles.help}>
          Describe what you want, for example: &quot;Change the main headline to Spring Sale starts now&quot; or
          &quot;Remove the hoodie photo.&quot; You will see it in the preview before anything goes live.
        </Text>
        {aiAvailable ? (
          <>
            <TextInput
              accessibilityLabel="What would you like to change?"
              maxLength={1000}
              multiline
              onChangeText={setPrompt}
              placeholder="What would you like to change?" placeholderTextColor={colors.mute}
              style={[styles.input, styles.promptInput]}
              value={prompt}
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy || prompt.trim().length < 3}
              onPress={() => run(async () => {
                setProposal((await request("/admin/site-content/propose", { method: "POST", body: { prompt } })) as unknown as Proposal);
                setTab("preview");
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
            {proposal.removals.map((image) => (
              <View key={image.id} style={styles.change}>
                <Text style={styles.label}>Remove photo</Text>
                <Image source={{ uri: `${backendUrl}/site-images/${image.id}` }} style={styles.thumb} />
                <Text style={styles.before}>{image.alt || (image.slot === "hero" ? "Main picture" : "Gallery photo")}</Text>
              </View>
            ))}
            {proposalHasWork ? (
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => apply({
                    changes: proposal.changes.map(({ key, value }) => ({ key, value })),
                    removeImageIds: proposal.removals.map((image) => image.id),
                  })}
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

        {notice ? <Text style={succeeded ? styles.success : styles.error}>{notice}</Text> : null}

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => run(async () => {
            await request("/admin/site-content/undo", { method: "POST" });
            await refresh("Undone. Your last wording change was removed.");
          })}
          style={styles.secondary}
        >
          <Text style={styles.secondaryText}>Undo my last wording change</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Photos</Text>
        <Text style={styles.help}>
          Photos go live as soon as you add them. PNG, JPG or WEBP, up to 5 MB. You can add up to {galleryLimit} gallery photos.
        </Text>
        <TextInput
          accessibilityLabel="Photo caption"
          maxLength={120}
          onChangeText={setCaption}
          placeholder="Caption for the next photo (optional)" placeholderTextColor={colors.mute}
          style={styles.input}
          value={caption}
        />
        <View style={styles.row}>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => upload("gallery")} style={[styles.button, busy && styles.disabled]}>
            <Text style={styles.buttonText}>Add gallery photo</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => upload("hero")} style={[styles.secondary, busy && styles.disabled]}>
            <Text style={styles.secondaryText}>Replace main picture</Text>
          </Pressable>
        </View>
        {hero ? <PhotoRow backendUrl={backendUrl} image={hero} label="Main picture (replaced)" onRemove={removeImage} /> : null}
        {gallery.map((image) => (
          <PhotoRow backendUrl={backendUrl} image={image} key={image.id} label="Gallery photo" onRemove={removeImage} />
        ))}
        {!hero && !gallery.length ? <Text style={styles.help}>No photos added yet.</Text> : null}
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
          onPress={() => apply({ changes: pendingEdits })}
          style={[styles.button, (busy || !pendingEdits.length) && styles.disabled]}
        >
          <Text style={styles.buttonText}>{pendingEdits.length ? `Publish ${pendingEdits.length} edit(s)` : "No edits yet"}</Text>
        </Pressable>
      </View>
    </View>
  );

  const previewPane = (
    <View style={[styles.previewPane, wide && styles.previewPaneWide]}>
      <Text style={styles.previewLabel}>
        Live preview{Object.keys(previewOverrides).length ? " — showing your unpublished changes" : ""}
      </Text>
      {createElement("iframe", {
        key: frameKey,
        ref: frame,
        src: `${siteUrl}#preview`,
        title: "Preview of your website",
        onLoad: sendPreview,
        style: { border: `1px solid ${colors.line}`, borderRadius: 14, width: "100%", flex: 1, minHeight: 560, background: "#fff" },
      })}
    </View>
  );

  return (
    <View style={styles.page}>
      <View style={styles.topBar}>
        <Text style={styles.topTitle}>Owner tools</Text>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="link"
            onPress={() => window.open(siteUrl, "_blank", "noopener")}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>Open my website</Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => window.location.assign(siteUrl)}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>Back to website</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.row}>
        <Pressable accessibilityRole="button" onPress={() => setSection("website")} style={section === "website" ? styles.button : styles.secondary}>
          <Text style={section === "website" ? styles.buttonText : styles.secondaryText}>Website</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setSection("customers")} style={section === "customers" ? styles.button : styles.secondary}>
          <Text style={section === "customers" ? styles.buttonText : styles.secondaryText}>Customer activity</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setSection("analytics")} style={section === "analytics" ? styles.button : styles.secondary}>
          <Text style={section === "analytics" ? styles.buttonText : styles.secondaryText}>Website analytics</Text>
        </Pressable>
      </View>
      {section === "customers" ? <CustomerDashboard request={request} /> : section === "analytics" ? (
        <WebsiteAnalyticsDashboard request={request} />
      ) : wide ? (
        <View style={styles.split}>
          <View style={styles.leftPane}>{controls}</View>
          {previewPane}
        </View>
      ) : (
        <>
          <View style={styles.row}>
            <Pressable accessibilityRole="button" onPress={() => setTab("edit")} style={tab === "edit" ? styles.button : styles.secondary}>
              <Text style={tab === "edit" ? styles.buttonText : styles.secondaryText}>Edit</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setTab("preview")} style={tab === "preview" ? styles.button : styles.secondary}>
              <Text style={tab === "preview" ? styles.buttonText : styles.secondaryText}>See my website</Text>
            </Pressable>
          </View>
          {tab === "edit" ? controls : previewPane}
        </>
      )}
    </View>
  );
}

function PhotoRow({
  backendUrl,
  image,
  label,
  onRemove,
}: {
  backendUrl: string;
  image: SiteImage;
  label: string;
  onRemove: (image: SiteImage) => void;
}) {
  return (
    <View style={styles.photoRow}>
      <Image accessibilityLabel={image.alt || label} source={{ uri: `${backendUrl}/site-images/${image.id}` }} style={styles.thumb} />
      <View style={styles.photoInfo}>
        <Text style={styles.label}>{label}</Text>
        {image.alt ? <Text style={styles.before}>{image.alt}</Text> : null}
      </View>
      <Pressable accessibilityRole="button" onPress={() => onRemove(image)} style={styles.secondary}>
        <Text style={styles.secondaryText}>Remove</Text>
      </Pressable>
    </View>
  );
}

// Owner area: Brand Bible website standard (Onyx, gold, Ivory, Lora).
const styles = StyleSheet.create({
  page: { backgroundColor: colors.onyx, padding: 16, gap: 16, minHeight: 600, width: "100%" },
  topBar: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 },
  topTitle: { fontSize: 22, fontWeight: "700", color: colors.gold, fontFamily: fonts.heading },
  split: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  leftPane: { width: 460 },
  column: { gap: 16, width: "100%" },
  previewPane: { gap: 8, width: "100%", minHeight: 600 },
  previewPaneWide: { flex: 1, height: 820 },
  previewLabel: { fontSize: 14, fontWeight: "600", color: colors.ivoryMuted, fontFamily: fonts.body },
  card: { backgroundColor: colors.onyxRaised, borderColor: colors.line, borderWidth: 1, borderRadius: radius.card, padding: 20, gap: 12, width: "100%", maxWidth: 760 },
  title: { fontSize: 24, fontWeight: "700", color: colors.gold, fontFamily: fonts.heading },
  help: { fontSize: 16, lineHeight: 24, color: colors.ivoryMuted, fontFamily: fonts.body },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: radius.field, padding: 12, fontSize: 16, color: colors.ivory, backgroundColor: colors.field, fontFamily: fonts.body },
  promptInput: { minHeight: 96, textAlignVertical: "top" },
  button: { backgroundColor: colors.gold, borderRadius: radius.pill, minHeight: 48, justifyContent: "center", paddingVertical: 12, paddingHorizontal: 22, alignItems: "center" },
  buttonText: { color: colors.onyx, fontSize: 16, fontWeight: "700", fontFamily: fonts.body },
  secondary: { borderWidth: 1, borderColor: colors.gold, borderRadius: radius.pill, minHeight: 48, justifyContent: "center", paddingVertical: 10, paddingHorizontal: 22, alignItems: "center" },
  secondaryText: { color: colors.gold, fontSize: 16, fontWeight: "600", fontFamily: fonts.body },
  disabled: { opacity: 0.5 },
  error: { color: colors.error, fontSize: 15, lineHeight: 22, fontFamily: fonts.body },
  success: { color: "#8FD19E", fontSize: 15, lineHeight: 22, fontWeight: "600", fontFamily: fonts.body },
  preview: { gap: 10, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  change: { gap: 4, backgroundColor: colors.onyx, borderColor: colors.line, borderWidth: 1, borderRadius: radius.field, padding: 12 },
  before: { color: colors.mute, fontSize: 15, fontFamily: fonts.body },
  after: { color: colors.ivory, fontSize: 16, fontWeight: "600", fontFamily: fonts.body },
  row: { flexDirection: "row", gap: 12, flexWrap: "wrap" },
  photoRow: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" },
  photoInfo: { flex: 1, minWidth: 120, gap: 2 },
  thumb: { width: 72, height: 72, borderRadius: radius.field, backgroundColor: colors.field },
  group: { gap: 10, marginTop: 8 },
  groupTitle: { fontSize: 18, fontWeight: "700", color: colors.gold, fontFamily: fonts.heading },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: "600", color: colors.ivoryMuted, fontFamily: fonts.body },
});
