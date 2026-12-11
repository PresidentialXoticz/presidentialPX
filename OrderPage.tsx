import { Picker } from "@react-native-picker/picker";
import * as DocumentPicker from "expo-document-picker";
import { LinearGradient } from "expo-linear-gradient";
import { useRef, useState } from "react";
import { trackWebsiteEvent } from "./webAnalytics";
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

const orderTypes = [
  "DTF Graphic Printing",
  "Custom Apparel",
  "Drinkware / Accessories",
  "Bulk / Business Order",
  "Not Sure Yet",
] as const;

const supportedFile = /\.(png|jpe?g|pdf|ai|svg)$/i;
const maximumFileSize = 10 * 1024 * 1024;

const normalizeBackendUrl = (value: string) => {
  try {
    const url = new URL(value.trim());
    const localHttp = url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1");
    if (
      (url.protocol !== "https:" && !localHttp) ||
      url.username || url.password || url.search || url.hash
    ) {
      return "";
    }
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
};

type OrderFields = {
  name: string;
  email: string;
  phone: string;
  orderType: string;
  garment: string;
  quantity: string;
  color: string;
  size: string;
  notes: string;
  rush: boolean;
};

const emptyFields: OrderFields = {
  name: "",
  email: "",
  phone: "",
  orderType: "",
  garment: "",
  quantity: "1",
  color: "",
  size: "",
  notes: "",
  rush: false,
};

export default function OrderPage({
  compact,
  backendUrl,
}: {
  compact: boolean;
  backendUrl: string;
}) {
  const formStarted = useRef(false);
  const [fields, setFields] = useState(emptyFields);
  const [designFile, setDesignFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [fileMessage, setFileMessage] = useState("");
  const [submissionMessage, setSubmissionMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [honeypot, setHoneypot] = useState("");
  const configuredBackendUrl = normalizeBackendUrl(backendUrl);
  const isConfigured = Boolean(configuredBackendUrl);

  const trackFormStart = () => {
    if (formStarted.current) return;
    formStarted.current = true;
    trackWebsiteEvent({
      backendUrl: configuredBackendUrl,
      eventType: "form_start",
      page: "order",
      action: "form",
    });
  };

  const updateField = <Key extends keyof OrderFields>(key: Key, value: OrderFields[Key]) => {
    trackFormStart();
    setFields((current) => ({ ...current, [key]: value }));
    setSubmissionMessage("");
  };

  const chooseDesign = async () => {
    trackFormStart();
    setFileMessage("");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/png", "image/jpeg", "application/pdf", "image/svg+xml", "application/postscript"],
        copyToCacheDirectory: true,
        multiple: false,
        base64: false,
      });
      if (result.canceled) return;

      const asset = result.assets[0];
      if (!asset || !supportedFile.test(asset.name)) {
        setFileMessage("Choose a PNG, JPG, PDF, AI, or SVG file.");
        return;
      }
      const fileSize = asset.size ?? asset.file?.size;
      if (fileSize === 0 || (fileSize !== undefined && fileSize > maximumFileSize)) {
        setFileMessage("Design files must be 10 MB or smaller.");
        return;
      }
      setDesignFile(asset);
    } catch {
      setFileMessage("The file picker could not be opened. Please try again.");
    }
  };

  const submitOrder = async () => {
    if (honeypot) return;
    const name = fields.name.trim();
    const email = fields.email.trim();
    const phone = fields.phone.trim();
    const quantity = Number(fields.quantity);

    if (!isConfigured) {
      setSubmissionMessage("Online requests are not enabled yet. Please try again later.");
      return;
    }
    if (name.length < 2 || name.length > 100) {
      setSubmissionMessage("Enter a name between 2 and 100 characters.");
      return;
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setSubmissionMessage("Enter a valid email address.");
      return;
    }
    if (phone && (phone.length > 25 || !/^[+()\d .-]{7,25}$/.test(phone))) {
      setSubmissionMessage("Check the phone number or leave it blank.");
      return;
    }
    if (!orderTypes.includes(fields.orderType as (typeof orderTypes)[number])) {
      setSubmissionMessage("Choose an order type.");
      return;
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100000) {
      setSubmissionMessage("Enter a quantity between 1 and 100,000.");
      return;
    }
    if (fields.garment.length > 120 || fields.color.length > 80 || fields.size.length > 120) {
      setSubmissionMessage("Shorten the item, color, or size details and try again.");
      return;
    }
    if (fields.notes.length > 1000) {
      setSubmissionMessage("Keep design notes under 1,000 characters.");
      return;
    }
    if (!designFile) {
      setFileMessage("Upload a design file to continue.");
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(0);
    setSubmissionMessage("");
    const formData = new FormData();
    formData.append("name", name);
    formData.append("email", email);
    if (phone) formData.append("phone", phone);
    formData.append("orderType", fields.orderType);
    formData.append("garment", fields.garment.trim());
    formData.append("quantity", String(quantity));
    formData.append("color", fields.color.trim());
    formData.append("size", fields.size.trim());
    formData.append("notes", fields.notes.trim());
    formData.append("rush", String(fields.rush));
    formData.append("website", "");

    const filename = designFile.name.split(/[\\/]/).pop()?.slice(0, 180) || "design-file";
    try {
      if (Platform.OS === "web" && designFile.file) {
        formData.append("design_file", designFile.file, filename);
      } else if (Platform.OS === "web") {
        const fileResponse = await fetch(designFile.uri);
        if (!fileResponse.ok) throw new Error("file_read_failed");
        formData.append("design_file", await fileResponse.blob(), filename);
      } else {
        formData.append("design_file", {
          uri: designFile.uri,
          name: filename,
          type: designFile.mimeType ?? "application/octet-stream",
        } as unknown as Blob);
      }

      const response = await new Promise<{ status: number; body: unknown }>((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open("POST", `${configuredBackendUrl}/public/order-inquiries`);
        request.timeout = 180_000;
        request.setRequestHeader("Accept", "application/json");
        request.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            setUploadProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
          }
        };
        request.upload.onload = () => setUploadProgress(null);
        request.onerror = () => reject(new Error("request_failed"));
        request.onabort = () => reject(new Error("request_aborted"));
        request.ontimeout = () => reject(new Error("request_timeout"));
        request.onload = () => {
          let body: unknown = null;
          try {
            body = JSON.parse(request.responseText);
          } catch {
            body = null;
          }
          resolve({ status: request.status, body });
        };
        request.send(formData);
      });

      if (response.status === 429) {
        setSubmissionMessage("Too many requests were sent from this connection. Please wait and try again.");
        return;
      }
      if (response.status === 413) {
        setSubmissionMessage("The design file is larger than 10 MB. Choose a smaller file and try again.");
        return;
      }
      if (response.status === 400 || response.status === 422) {
        setSubmissionMessage("The request or design file could not be accepted. Check the file type and size, then try again.");
        return;
      }
      if (response.status === 502 || response.status === 503) {
        setSubmissionMessage("Order submissions are temporarily unavailable. Please try again later.");
        return;
      }
      if (response.status < 200 || response.status >= 300) throw new Error("request_failed");
      const result = response.body;
      if (typeof result !== "object" || result === null) throw new Error("request_not_confirmed");
      const confirmed = result as { status?: unknown; id?: unknown };
      if (response.status !== 201 || confirmed.status !== "received" || typeof confirmed.id !== "string") {
        throw new Error("request_not_confirmed");
      }
      trackWebsiteEvent({
        backendUrl: configuredBackendUrl,
        eventType: "inquiry_submit",
        page: "order",
        action: "form",
      });
      setFields(emptyFields);
      setDesignFile(null);
      formStarted.current = false;
      setFileMessage("");
      setSubmissionMessage("Your request has been sent. We typically respond within 1–2 business days.");
    } catch (error) {
      setSubmissionMessage(
        error instanceof Error && error.message === "request_timeout"
          ? "The upload took too long and we couldn’t confirm it. Check your connection, choose a smaller file, and if needed contact us before submitting again."
          : "We couldn’t send your request. Please check your connection and try again.",
      );
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  return (
    <>
      <LinearGradient
        colors={["#10171f", "#1c3438", "#253449"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.intro}
      >
        <View style={styles.contentWidth}>
          <Text style={styles.eyebrow}>CUSTOM ORDERS</Text>
          <Text style={[styles.title, compact && styles.titleCompact]}>Start Your Custom Order</Text>
          <Text style={styles.introText}>
            Tell us what you&apos;re looking for and upload your design — we&apos;ll
            follow up with pricing, proof, and timeline.
          </Text>
        </View>
      </LinearGradient>

      <LinearGradient
        colors={["#f4f1e9", "#e6eee9"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={styles.formSection}
      >
        <View style={styles.formCard}>
          {!isConfigured ? (
            <View accessibilityRole="alert" style={styles.configNotice}>
              <Text style={styles.configNoticeTitle}>Submissions are not enabled yet</Text>
              <Text style={styles.configNoticeText}>
                Set EXPO_PUBLIC_BACKEND_URL to your HTTPS backend address before accepting requests.
              </Text>
            </View>
          ) : null}

          <View style={styles.formRow}>
            <FormField
              autoComplete="name"
              label="Full Name"
              maxLength={100}
              onChangeText={(value) => updateField("name", value)}
              required
              value={fields.name}
            />
            <FormField
              autoComplete="email"
              keyboardType="email-address"
              label="Email Address"
              maxLength={254}
              onChangeText={(value) => updateField("email", value)}
              required
              value={fields.email}
            />
          </View>

          <View style={styles.formRow}>
            <FormField
              autoComplete="tel"
              keyboardType="phone-pad"
              label="Phone Number"
              maxLength={25}
              onChangeText={(value) => updateField("phone", value)}
              value={fields.phone}
            />
            <View style={styles.formGroup}>
              <Text style={styles.label}>
                Order Type <Text style={styles.required}>*</Text>
              </Text>
              <View style={styles.pickerWrap}>
                <Picker
                  accessibilityLabel="Order Type"
                  onValueChange={(value) => updateField("orderType", value)}
                  selectedValue={fields.orderType}
                  style={styles.picker}
                >
                  <Picker.Item label="Select one" value="" />
                  <Picker.Item label="DTF Graphic Printing" value="DTF Graphic Printing" />
                  <Picker.Item label="Custom Apparel (shirts, hoodies, hats)" value="Custom Apparel" />
                  <Picker.Item label="Drinkware / Accessories" value="Drinkware / Accessories" />
                  <Picker.Item label="Bulk / Business Order" value="Bulk / Business Order" />
                  <Picker.Item label="Not Sure Yet" value="Not Sure Yet" />
                </Picker>
              </View>
            </View>
          </View>

          <View style={styles.formRow}>
            <FormField
              autoCapitalize="sentences"
              label="Item / Garment Type"
              maxLength={120}
              onChangeText={(value) => updateField("garment", value)}
              placeholder="e.g., Hoodie, T-shirt, Mug"
              value={fields.garment}
            />
            <FormField
              keyboardType="number-pad"
              label="Quantity"
              maxLength={6}
              onChangeText={(value) => updateField("quantity", value.replace(/\D/g, ""))}
              value={fields.quantity}
            />
          </View>

          <View style={styles.formRow}>
            <FormField
              label="Garment Color"
              maxLength={80}
              onChangeText={(value) => updateField("color", value)}
              placeholder="e.g., Black, White, Heather Grey"
              value={fields.color}
            />
            <FormField
              label="Size(s) Needed"
              maxLength={120}
              onChangeText={(value) => updateField("size", value)}
              placeholder="e.g., M, or mixed sizes"
              value={fields.size}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.label}>
              Upload Your Design <Text style={styles.required}>*</Text>
            </Text>
            <View style={styles.fileUpload}>
              <Pressable
                accessibilityRole="button"
                onPress={chooseDesign}
                style={styles.fileButton}
              >
                <Text style={styles.fileButtonText}>
                  {designFile ? "Choose a different file" : "Choose a design file"}
                </Text>
              </Pressable>
              <Text numberOfLines={2} style={styles.fileName}>
                {designFile?.name ?? "No file selected"}
              </Text>
              <Text style={styles.fileHint}>
                PNG, JPG, PDF, AI, or SVG. Up to 10 MB; high resolution preferred (300 DPI).
              </Text>
            </View>
            {fileMessage ? <Text style={styles.errorText}>{fileMessage}</Text> : null}
          </View>

          <View style={styles.formGroup}>
            <FormField
              label="Design Details / Notes"
              maxLength={1000}
              multiline
              onChangeText={(value) => updateField("notes", value)}
              placeholder="Tell us about placement, colors, sizing of the print, or anything else we should know."
              value={fields.notes}
            />
            <Text style={styles.characterCount}>{fields.notes.length}/1000</Text>
          </View>

          <View style={styles.rushRow}>
            <Switch
              accessibilityLabel="This is a rush order"
              onValueChange={(value) => updateField("rush", value)}
              thumbColor={fields.rush ? "#f4f1e9" : undefined}
              trackColor={{ false: "#cfc9ba", true: "#6e1e2b" }}
              value={fields.rush}
            />
            <Text style={styles.rushLabel}>This is a rush order</Text>
          </View>

          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.honeypot}
          >
            <TextInput
              autoComplete="off"
              onChangeText={setHoneypot}
              value={honeypot}
            />
          </View>

          <View style={styles.privacyNotice}>
            <Text style={styles.privacyNoticeTitle}>Privacy notice</Text>
            <Text style={styles.privacyNote}>
              When you submit this form, your contact details, order information, notes, and design
              file are sent to Presidential Xoticz&apos;s backend. The design file is stored in
              private business file storage so the business can review and respond to your request.
              Do not include payment details, passwords, government IDs, or other sensitive personal
              information.
            </Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(`${configuredBackendUrl}/privacy`)}
              style={styles.privacyLink}
            >
              <Text style={styles.privacyLinkText}>Read the full privacy policy</Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !isConfigured || isSubmitting }}
            disabled={!isConfigured || isSubmitting}
            onPress={submitOrder}
            style={[styles.submitButton, (!isConfigured || isSubmitting) && styles.submitDisabled]}
          >
            <Text style={styles.submitText}>
              {isSubmitting
                ? uploadProgress === null
                  ? "Saving Request..."
                  : `Uploading Design (${uploadProgress}%)...`
                : "Submit Custom Order Request"}
            </Text>
          </Pressable>

          {submissionMessage ? (
            <Text accessibilityRole="alert" style={styles.statusText}>
              {submissionMessage}
            </Text>
          ) : null}
          <Text style={styles.footnote}>
            We typically respond within 1–2 business days with pricing and a proof.
          </Text>
        </View>
      </LinearGradient>
    </>
  );
}

function FormField({
  label,
  required = false,
  multiline = false,
  ...inputProps
}: TextInputProps & { label: string; required?: boolean }) {
  return (
    <View style={styles.formGroup}>
      <Text style={styles.label}>
        {label} {required ? <Text style={styles.required}>*</Text> : null}
      </Text>
      <TextInput
        {...inputProps}
        accessibilityLabel={required ? `${label} required` : label}
        multiline={multiline}
        placeholderTextColor="#8a867d"
        style={[styles.input, multiline && styles.textarea]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: 26, paddingVertical: 68 },
  contentWidth: { alignSelf: "center", maxWidth: 720, width: "100%" },
  eyebrow: { color: "#d5b56e", fontSize: 10, letterSpacing: 2.2, marginBottom: 14 },
  title: { color: "#f2efe7", fontFamily: "Georgia", fontSize: 44, lineHeight: 53 },
  titleCompact: { fontSize: 34, lineHeight: 42 },
  introText: { color: "#c2c8bc", fontSize: 15, lineHeight: 25, marginTop: 12, maxWidth: 600 },
  formSection: { alignItems: "center", paddingHorizontal: 18, paddingVertical: 48 },
  formCard: {
    backgroundColor: "#f9f7f1",
    borderRadius: 8,
    maxWidth: 720,
    padding: 30,
    width: "100%",
  },
  configNotice: {
    backgroundColor: "#f1e5d1",
    borderLeftColor: "#b0904f",
    borderLeftWidth: 3,
    marginBottom: 22,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  configNoticeTitle: { color: "#332c20", fontSize: 14, fontWeight: "600" },
  configNoticeText: { color: "#514a3e", fontSize: 13, lineHeight: 20, marginTop: 3 },
  formRow: { flexDirection: "row", gap: 16 },
  formRowCompact: { flexDirection: "column", gap: 0 },
  formGroup: { flex: 1, marginBottom: 16, minWidth: 0 },
  label: { color: "#292a2d", fontSize: 14, fontWeight: "600", marginBottom: 6 },
  required: { color: "#6e1e2b" },
  input: {
    backgroundColor: "#ffffff",
    borderColor: "#dad5c9",
    borderRadius: 8,
    borderWidth: 1,
    color: "#1f2023",
    fontSize: 15,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 11,
    width: "100%",
  },
  textarea: { minHeight: 118, textAlignVertical: "top" },
  pickerWrap: {
    backgroundColor: "#ffffff",
    borderColor: "#dad5c9",
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 48,
    overflow: "hidden",
  },
  picker: { color: "#1f2023", height: 48, width: "100%" },
  fileUpload: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#c9c2b4",
    borderRadius: 8,
    borderStyle: "dashed",
    borderWidth: 2,
    padding: 16,
  },
  fileButton: {
    alignItems: "center",
    borderColor: "#b0904f",
    borderRadius: 6,
    borderWidth: 1,
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  fileButtonText: { color: "#332c20", fontSize: 13, fontWeight: "600" },
  fileName: { color: "#3f403e", fontSize: 13, marginTop: 10, maxWidth: "100%" },
  fileHint: { color: "#77736c", fontSize: 12, lineHeight: 18, marginTop: 6, textAlign: "center" },
  errorText: { color: "#8a2634", fontSize: 12, marginTop: 6 },
  characterCount: { color: "#77736c", fontSize: 11, marginTop: 4, textAlign: "right" },
  rushRow: { alignItems: "center", flexDirection: "row", gap: 10, marginBottom: 8 },
  rushLabel: { color: "#303136", fontSize: 14 },
  honeypot: { height: 0, left: -10000, opacity: 0, pointerEvents: "none", position: "absolute", width: 1 },
  privacyNotice: {
    backgroundColor: "#f1eee6",
    borderLeftColor: "#b0904f",
    borderLeftWidth: 3,
    marginTop: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  privacyNoticeTitle: { color: "#292a2d", fontSize: 13, fontWeight: "600" },
  privacyLink: { alignSelf: "flex-start", marginTop: 8, minHeight: 24, justifyContent: "center" },
  privacyLinkText: { color: "#6e1e2b", fontSize: 12, fontWeight: "600", textDecorationLine: "underline" },
  submitButton: {
    alignItems: "center",
    backgroundColor: "#6e1e2b",
    borderRadius: 8,
    justifyContent: "center",
    marginTop: 12,
    minHeight: 54,
    paddingHorizontal: 16,
  },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: "#f9f7f1", fontSize: 15, fontWeight: "600", textAlign: "center" },
  statusText: { color: "#253449", fontSize: 13, lineHeight: 20, marginTop: 14, textAlign: "center" },
  privacyNote: { color: "#6f6b64", fontSize: 12, lineHeight: 18, marginTop: 16, textAlign: "center" },
  footnote: { color: "#77736c", fontSize: 12, lineHeight: 18, marginTop: 12, textAlign: "center" },
});