import { LinearGradient } from "expo-linear-gradient";
import { useState, type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

const products = ["T-shirt", "Hoodie", "Sweatsuit set", "Sweatpants", "Drinkware", "Other"] as const;
const fitOptions = ["Runs small", "True to size", "Runs large"] as const;
const shopAgainOptions = ["Yes", "Maybe", "No"] as const;
const ratingWords = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

type Product = (typeof products)[number];

type FeedbackFields = {
  orderNumber: string;
  products: Product[];
  otherProduct: string;
  overallRating: number;
  qualityRating: number;
  fit: string;
  loveMost: string;
  improve: string;
  shopAgain: string;
  name: string;
  email: string;
  phone: string;
  earlyAccess: boolean;
  sharePermission: boolean;
};

const emptyFields: FeedbackFields = {
  orderNumber: "",
  products: [],
  otherProduct: "",
  overallRating: 0,
  qualityRating: 0,
  fit: "",
  loveMost: "",
  improve: "",
  shopAgain: "",
  name: "",
  email: "",
  phone: "",
  earlyAccess: false,
  sharePermission: false,
};

type FieldErrors = Partial<Record<keyof FeedbackFields, string>>;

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

const validate = (fields: FeedbackFields): FieldErrors => {
  const errors: FieldErrors = {};
  if (!/^PX-\d{4}-\d{4,6}$/i.test(fields.orderNumber.trim())) {
    errors.orderNumber = "Enter your order number, for example PX-2026-0001.";
  }
  if (!fields.products.length) errors.products = "Choose at least one item.";
  if (fields.products.includes("Other") && !fields.otherProduct.trim()) {
    errors.otherProduct = "Tell us what else you purchased.";
  }
  if (!fields.overallRating) errors.overallRating = "Choose a rating from 1 to 5 stars.";
  if (!fields.qualityRating) errors.qualityRating = "Choose a rating from 1 to 5 stars.";
  if (!fields.fit) errors.fit = "Choose one.";
  if (fields.loveMost.trim().length < 2) errors.loveMost = "Tell us what you love.";
  if (fields.improve.trim().length < 2) errors.improve = "Tell us one thing we could do better.";
  if (!fields.shopAgain) errors.shopAgain = "Choose one.";
  if (fields.name.trim().length < 2) errors.name = "Enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = "Enter a valid email address.";
  if (!/^[+()\d .-]{7,25}$/.test(fields.phone.trim())) errors.phone = "Enter a valid phone number.";
  return errors;
};

export default function FeedbackPage({
  compact,
  backendUrl,
}: {
  compact: boolean;
  backendUrl: string;
}) {
  const [fields, setFields] = useState(emptyFields);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submissionMessage, setSubmissionMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const configuredBackendUrl = normalizeBackendUrl(backendUrl);
  const isConfigured = Boolean(configuredBackendUrl);

  const updateField = <Key extends keyof FeedbackFields>(key: Key, value: FeedbackFields[Key]) => {
    setFields((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setSubmissionMessage("");
  };

  const toggleProduct = (product: Product) => {
    const next = fields.products.includes(product)
      ? fields.products.filter((item) => item !== product)
      : [...fields.products, product];
    updateField("products", next);
    if (product === "Other") setErrors((current) => ({ ...current, otherProduct: undefined }));
  };

  const submitFeedback = async () => {
    if (honeypot) return;
    if (!isConfigured) {
      setSubmissionMessage("Online feedback is not enabled yet. Please try again later.");
      return;
    }
    const nextErrors = validate(fields);
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) {
      setSubmissionMessage("Please finish the highlighted questions.");
      return;
    }

    setIsSubmitting(true);
    setSubmissionMessage("");
    try {
      const response = await fetch(`${configuredBackendUrl}/public/feedback`, {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: fields.orderNumber.trim().toUpperCase(),
          products: fields.products,
          otherProduct: fields.products.includes("Other") ? fields.otherProduct.trim() : "",
          overallRating: fields.overallRating,
          qualityRating: fields.qualityRating,
          fit: fields.fit,
          loveMost: fields.loveMost.trim(),
          improve: fields.improve.trim(),
          shopAgain: fields.shopAgain,
          name: fields.name.trim(),
          email: fields.email.trim(),
          phone: fields.phone.trim(),
          earlyAccess: fields.earlyAccess,
          sharePermission: fields.sharePermission,
          website: "",
        }),
      });
      if (response.status === 429) {
        setSubmissionMessage("Too many responses were sent from this connection. Please wait and try again.");
        return;
      }
      if (response.status === 400) {
        setSubmissionMessage("Some answers could not be accepted. Check each question and try again.");
        return;
      }
      if (response.status !== 201) throw new Error("request_failed");
      const result = (await response.json().catch(() => null)) as { status?: unknown } | null;
      if (result?.status !== "received") throw new Error("request_not_confirmed");
      setFields(emptyFields);
      setSubmitted(true);
    } catch {
      setSubmissionMessage("We couldn’t send your feedback. Please check your connection and try again.");
    } finally {
      setIsSubmitting(false);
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
          <Text style={styles.eyebrow}>CUSTOMER FEEDBACK</Text>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[styles.title, compact && styles.titleCompact]}
          >
            How did we do?
          </Text>
          <Text style={styles.introText}>
            Your honest feedback shapes every piece we make. It takes about two minutes.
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
          {submitted ? (
            <View accessibilityRole="alert" style={styles.thankYou}>
              <Text style={styles.thankYouTitle}>Thank you.</Text>
              <Text style={styles.thankYouText}>
                Your feedback helps us create better pieces for you.
              </Text>
              <Text style={styles.thankYouSignature}>— Presidential Xoticz</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSubmitted(false)}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Share more feedback</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {!isConfigured ? (
                <View accessibilityRole="alert" style={styles.configNotice}>
                  <Text style={styles.configNoticeTitle}>Feedback is not enabled yet</Text>
                  <Text style={styles.configNoticeText}>
                    Set EXPO_PUBLIC_BACKEND_URL to your HTTPS backend address before accepting feedback.
                  </Text>
                </View>
              ) : null}

              <Text style={styles.sectionTitle}>Your order</Text>
              <FormField
                autoCapitalize="characters"
                error={errors.orderNumber}
                hint="You'll find it on your invoice or packing slip."
                label="Order number"
                maxLength={14}
                onChangeText={(value) => updateField("orderNumber", value)}
                placeholder="PX-2026-0001"
                value={fields.orderNumber}
              />
              <Question error={errors.products} hint="Choose all that apply" label="What did you purchase?">
                <View style={styles.chips}>
                  {products.map((product) => (
                    <Chip
                      key={product}
                      label={product}
                      multiple
                      onPress={() => toggleProduct(product)}
                      selected={fields.products.includes(product)}
                    />
                  ))}
                </View>
              </Question>
              {fields.products.includes("Other") ? (
                <FormField
                  error={errors.otherProduct}
                  label="What else did you purchase?"
                  maxLength={120}
                  onChangeText={(value) => updateField("otherProduct", value)}
                  value={fields.otherProduct}
                />
              ) : null}

              <Text style={styles.sectionTitle}>Your ratings</Text>
              <Question error={errors.overallRating} label="How would you rate your overall purchase?">
                <Stars
                  label="Overall purchase"
                  onChange={(value) => updateField("overallRating", value)}
                  value={fields.overallRating}
                />
              </Question>
              <Question error={errors.qualityRating} label="How was the quality?">
                <Stars
                  label="Quality"
                  onChange={(value) => updateField("qualityRating", value)}
                  value={fields.qualityRating}
                />
              </Question>
              <Question error={errors.fit} label="How did it fit?">
                <View accessibilityRole="radiogroup" style={styles.chips}>
                  {fitOptions.map((option) => (
                    <Chip
                      key={option}
                      label={option}
                      onPress={() => updateField("fit", option)}
                      selected={fields.fit === option}
                    />
                  ))}
                </View>
              </Question>

              <Text style={styles.sectionTitle}>Your thoughts</Text>
              <FormField
                error={errors.loveMost}
                label="What do you love most about your purchase?"
                maxLength={2000}
                multiline
                onChangeText={(value) => updateField("loveMost", value)}
                value={fields.loveMost}
              />
              <FormField
                error={errors.improve}
                label="What could we improve?"
                maxLength={2000}
                multiline
                onChangeText={(value) => updateField("improve", value)}
                value={fields.improve}
              />
              <Question error={errors.shopAgain} label="Would you shop with us again?">
                <View accessibilityRole="radiogroup" style={styles.chips}>
                  {shopAgainOptions.map((option) => (
                    <Chip
                      key={option}
                      label={option}
                      onPress={() => updateField("shopAgain", option)}
                      selected={fields.shopAgain === option}
                    />
                  ))}
                </View>
              </Question>

              <Text style={styles.sectionTitle}>Stay in touch</Text>
              <View style={[styles.formRow, compact && styles.formRowCompact]}>
                <FormField
                  autoComplete="name"
                  error={errors.name}
                  label="Name"
                  maxLength={100}
                  onChangeText={(value) => updateField("name", value)}
                  value={fields.name}
                />
                <FormField
                  autoComplete="email"
                  error={errors.email}
                  keyboardType="email-address"
                  label="Email"
                  maxLength={254}
                  onChangeText={(value) => updateField("email", value)}
                  value={fields.email}
                />
                <FormField
                  autoComplete="tel"
                  error={errors.phone}
                  keyboardType="phone-pad"
                  label="Phone"
                  maxLength={25}
                  onChangeText={(value) => updateField("phone", value)}
                  value={fields.phone}
                />
              </View>
              <CheckRow
                checked={fields.earlyAccess}
                label="Yes, email me early access to future drops."
                onPress={() => updateField("earlyAccess", !fields.earlyAccess)}
              />
              <CheckRow
                checked={fields.sharePermission}
                label="You may share my comments, with my first name only, on your website or social media."
                onPress={() => updateField("sharePermission", !fields.sharePermission)}
              />

              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={styles.honeypot}
              >
                <TextInput autoComplete="off" onChangeText={setHoneypot} value={honeypot} />
              </View>

              <View style={styles.privacyNotice}>
                <Text style={styles.privacyNote}>
                  We use your contact details only to follow up on your feedback, and for
                  early-access emails if you check that box.
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !isConfigured || isSubmitting }}
                disabled={!isConfigured || isSubmitting}
                onPress={submitFeedback}
                style={[styles.submitButton, (!isConfigured || isSubmitting) && styles.submitDisabled]}
              >
                <Text style={styles.submitText}>
                  {isSubmitting ? "Sending Feedback..." : "Send My Feedback"}
                </Text>
              </Pressable>

              {submissionMessage ? (
                <Text accessibilityRole="alert" style={styles.statusText}>
                  {submissionMessage}
                </Text>
              ) : null}
            </>
          )}
        </View>
      </LinearGradient>
    </>
  );
}

function Question({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.formGroup}>
      <Text style={styles.label}>
        {label} <Text style={styles.required}>*</Text>
        {hint ? <Text style={styles.hintInline}>  {hint}</Text> : null}
      </Text>
      {children}
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

function FormField({
  label,
  hint,
  error,
  multiline = false,
  ...inputProps
}: TextInputProps & { label: string; hint?: string; error?: string }) {
  return (
    <View style={styles.formGroup}>
      <Text style={styles.label}>
        {label} <Text style={styles.required}>*</Text>
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <TextInput
        {...inputProps}
        accessibilityLabel={`${label} required`}
        multiline={multiline}
        placeholderTextColor="#8a867d"
        style={[styles.input, multiline && styles.textarea, error ? styles.inputError : null]}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

function Chip({
  label,
  selected,
  onPress,
  multiple = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  multiple?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={multiple ? "checkbox" : "radio"}
      accessibilityState={multiple ? { checked: selected } : { selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function Stars({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <View accessibilityLabel={label} accessibilityRole="radiogroup" style={styles.starsRow}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable
          accessibilityLabel={`${star} of 5 stars`}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === star }}
          key={star}
          onPress={() => onChange(star)}
          style={styles.starButton}
        >
          <Text style={[styles.star, star <= value && styles.starActive]}>★</Text>
        </Pressable>
      ))}
      {value ? <Text style={styles.starLabel}>{`${value} of 5 — ${ratingWords[value]}`}</Text> : null}
    </View>
  );
}

function CheckRow({
  label,
  checked,
  onPress,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={onPress}
      style={styles.checkRow}
    >
      <View style={[styles.checkBox, checked && styles.checkBoxChecked]}>
        {checked ? <Text style={styles.checkMark}>✓</Text> : null}
      </View>
      <Text style={styles.checkLabel}>
        {label} <Text style={styles.optional}>Optional</Text>
      </Text>
    </Pressable>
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
  sectionTitle: {
    borderBottomColor: "#dad5c9",
    borderBottomWidth: 1,
    color: "#8c6519",
    fontFamily: "Georgia",
    fontSize: 20,
    marginBottom: 14,
    marginTop: 10,
    paddingBottom: 6,
  },
  formRow: { flexDirection: "row", gap: 16 },
  formRowCompact: { flexDirection: "column", gap: 0 },
  formGroup: { flex: 1, marginBottom: 16, minWidth: 0 },
  label: { color: "#292a2d", fontSize: 14, fontWeight: "600", marginBottom: 6 },
  required: { color: "#6e1e2b" },
  hint: { color: "#77736c", fontSize: 12, marginBottom: 6 },
  hintInline: { color: "#77736c", fontSize: 12, fontWeight: "400" },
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
  inputError: { borderColor: "#8a2634" },
  textarea: { minHeight: 118, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: {
    backgroundColor: "#ffffff",
    borderColor: "#dad5c9",
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 18,
  },
  chipSelected: { backgroundColor: "#10171f", borderColor: "#b0904f" },
  chipText: { color: "#292a2d", fontSize: 14 },
  chipTextSelected: { color: "#d5b56e", fontWeight: "600" },
  starsRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap" },
  starButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  star: { color: "#cfc9ba", fontSize: 34, lineHeight: 40 },
  starActive: { color: "#b0904f" },
  starLabel: { color: "#77736c", fontSize: 13, marginLeft: 8 },
  checkRow: { alignItems: "flex-start", flexDirection: "row", gap: 12, marginBottom: 12, minHeight: 44 },
  checkBox: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#b0904f",
    borderRadius: 4,
    borderWidth: 1,
    height: 24,
    justifyContent: "center",
    marginTop: 1,
    width: 24,
  },
  checkBoxChecked: { backgroundColor: "#10171f" },
  checkMark: { color: "#d5b56e", fontSize: 15, fontWeight: "700" },
  checkLabel: { color: "#303136", flex: 1, fontSize: 14, lineHeight: 22 },
  optional: { color: "#77736c", fontSize: 12 },
  errorText: { color: "#8a2634", fontSize: 12, marginTop: 6 },
  honeypot: { height: 0, left: -10000, opacity: 0, pointerEvents: "none", position: "absolute", width: 1 },
  privacyNotice: {
    backgroundColor: "#f1eee6",
    borderLeftColor: "#b0904f",
    borderLeftWidth: 3,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  privacyNote: { color: "#6f6b64", fontSize: 12, lineHeight: 18 },
  submitButton: {
    alignItems: "center",
    backgroundColor: "#6e1e2b",
    borderRadius: 8,
    justifyContent: "center",
    marginTop: 16,
    minHeight: 54,
    paddingHorizontal: 16,
  },
  submitDisabled: { opacity: 0.5 },
  submitText: { color: "#f9f7f1", fontSize: 15, fontWeight: "600", textAlign: "center" },
  statusText: { color: "#8a2634", fontSize: 13, lineHeight: 20, marginTop: 14, textAlign: "center" },
  thankYou: { alignItems: "center", paddingVertical: 24 },
  thankYouTitle: { color: "#8c6519", fontFamily: "Georgia", fontSize: 40, lineHeight: 48 },
  thankYouText: { color: "#292a2d", fontSize: 16, lineHeight: 24, marginTop: 10, textAlign: "center" },
  thankYouSignature: { color: "#8c6519", fontSize: 15, fontStyle: "italic", marginTop: 8 },
  secondaryButton: {
    alignItems: "center",
    borderColor: "#b0904f",
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 24,
    minHeight: 48,
    paddingHorizontal: 20,
  },
  secondaryButtonText: { color: "#332c20", fontSize: 14, fontWeight: "600" },
});
