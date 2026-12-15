import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ReactNode } from "react";
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { colors, fonts, goldGradient, loadBrandFonts, radius, type } from "./theme";

const pLeafLogo = require("./p-leaf-gold.png");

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
  if (!fields.shopAgain) errors.shopAgain = "Choose one.";
  if (fields.name.trim().length < 2) errors.name = "Enter your name.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.trim())) errors.email = "Enter a valid email address.";
  const phone = fields.phone.trim();
  const phoneDigits = phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (phone && (!/^[+()\d .-]{10,25}$/.test(phone) || phoneDigits.length !== 10)) {
    errors.phone = "Enter a 10-digit phone number.";
  }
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

  useEffect(loadBrandFonts, []);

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
      <View style={styles.intro}>
        <View style={styles.contentWidth}>
          <Image
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            resizeMode="contain"
            source={pLeafLogo}
            style={[styles.logo, compact && styles.logoCompact]}
          />
          <Text style={[styles.wordmark, compact && styles.wordmarkCompact]}>PRESIDENTIAL XOTICZ</Text>
          <Text style={styles.tagline}>Live Luxurious</Text>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[styles.title, compact && styles.titleCompact]}
          >
            How did we do?
          </Text>
          <Text style={styles.introText}>
            Two minutes of honest feedback shapes every piece we make.
          </Text>
        </View>
      </View>

      <View style={styles.formSection}>
        <View style={[styles.formCard, compact && styles.formCardCompact]}>
          {submitted ? (
            <View accessibilityRole="alert" style={styles.thankYou}>
              <Text accessibilityRole="header" aria-level={2} style={styles.thankYouTitle}>Thank you.</Text>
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
                optional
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
                  rowItem={!compact}
                  error={errors.name}
                  label="Name"
                  maxLength={100}
                  onChangeText={(value) => updateField("name", value)}
                  value={fields.name}
                />
                <FormField
                  autoComplete="email"
                  rowItem={!compact}
                  error={errors.email}
                  keyboardType="email-address"
                  label="Email"
                  maxLength={254}
                  onChangeText={(value) => updateField("email", value)}
                  value={fields.email}
                />
                <FormField
                  autoComplete="tel"
                  rowItem={!compact}
                  error={errors.phone}
                  keyboardType="phone-pad"
                  label="Phone"
                  optional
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
                <LinearGradient
                  colors={goldGradient}
                  end={{ x: 0, y: 1 }}
                  start={{ x: 0, y: 0 }}
                  style={styles.submitFill}
                >
                  <Text style={styles.submitText}>
                    {isSubmitting ? "Sending your feedback…" : "Send my feedback"}
                  </Text>
                </LinearGradient>
              </Pressable>

              {submissionMessage ? (
                <Text accessibilityRole="alert" style={styles.statusText}>
                  {submissionMessage}
                </Text>
              ) : null}
            </>
          )}
        </View>
      </View>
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
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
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
  optional = false,
  rowItem = false,
  ...inputProps
}: TextInputProps & { label: string; hint?: string; error?: string; optional?: boolean; rowItem?: boolean }) {
  return (
    <View style={[styles.formGroup, rowItem && styles.formRowItem]}>
      <Text style={styles.label}>
        {label}{" "}
        {optional ? <Text style={styles.hintInline}> Optional</Text> : <Text style={styles.required}>*</Text>}
      </Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      <TextInput
        {...inputProps}
        accessibilityLabel={optional ? `${label} optional` : `${label} required`}
        multiline={multiline}
        placeholderTextColor={colors.mute}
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
  intro: {
    backgroundColor: colors.onyx,
    paddingBottom: 96,
    paddingHorizontal: 24,
    paddingTop: 56,
  },
  contentWidth: { alignItems: "center", alignSelf: "center", maxWidth: 720, width: "100%" },
  logo: { height: 92, marginBottom: 14, width: 74 },
  logoCompact: { height: 72, marginBottom: 12, width: 58 },
  wordmark: {
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: 26,
    fontWeight: "700",
    letterSpacing: 2,
    textAlign: "center",
  },
  wordmarkCompact: { fontSize: 20, letterSpacing: 1.2 },
  tagline: {
    color: colors.gold,
    fontFamily: fonts.body,
    fontSize: 16,
    fontStyle: "italic",
    fontWeight: "500",
    marginBottom: 26,
    marginTop: 6,
  },
  title: {
    color: colors.ivory,
    fontFamily: fonts.heading,
    fontSize: type.title,
    fontWeight: "700",
    lineHeight: 52,
    textAlign: "center",
  },
  titleCompact: { fontSize: type.titleCompact, lineHeight: 40 },
  introText: {
    color: colors.ivoryMuted,
    fontFamily: fonts.body,
    fontSize: type.body,
    lineHeight: 27,
    marginTop: 12,
    maxWidth: 560,
    textAlign: "center",
  },
  formSection: {
    alignItems: "center",
    backgroundColor: colors.onyx,
    paddingBottom: 64,
    paddingHorizontal: 16,
  },
  formCard: {
    backgroundColor: colors.onyxRaised,
    borderColor: colors.line,
    borderRadius: radius.card,
    borderWidth: 1,
    marginTop: -64,
    maxWidth: 820,
    padding: 32,
    width: "100%",
  },
  formCardCompact: { padding: 20 },
  configNotice: {
    backgroundColor: colors.field,
    borderLeftColor: colors.gold,
    borderLeftWidth: 3,
    marginBottom: 22,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  configNoticeTitle: { color: colors.ivory, fontFamily: fonts.body, fontSize: type.body, fontWeight: "600" },
  configNoticeText: { color: colors.mute, fontFamily: fonts.body, fontSize: type.small, lineHeight: 21, marginTop: 3 },
  sectionTitle: {
    borderBottomColor: colors.line,
    borderBottomWidth: 1,
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: type.section,
    fontWeight: "700",
    marginBottom: 16,
    marginTop: 14,
    paddingBottom: 8,
  },
  formRow: { flexDirection: "row", gap: 14 },
  formRowCompact: { flexDirection: "column", gap: 0 },
  // Each question takes its natural height. Only side-by-side fields share a row's width.
  formGroup: { marginBottom: 20 },
  formRowItem: { flex: 1, minWidth: 0 },
  label: { color: colors.ivory, fontFamily: fonts.body, fontSize: type.label, fontWeight: "600", marginBottom: 8 },
  required: { color: colors.gold },
  hint: { color: colors.mute, fontFamily: fonts.body, fontSize: type.small, marginBottom: 8 },
  hintInline: { color: colors.mute, fontFamily: fonts.body, fontSize: 15, fontWeight: "400" },
  input: {
    backgroundColor: colors.field,
    borderColor: colors.line,
    borderRadius: radius.field,
    borderWidth: 1,
    color: colors.ivory,
    fontFamily: fonts.body,
    fontSize: type.field,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    width: "100%",
  },
  inputError: { borderColor: colors.error },
  textarea: { minHeight: 110, textAlignVertical: "top" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  chip: {
    backgroundColor: colors.field,
    borderColor: colors.line,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 18,
  },
  chipSelected: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { color: colors.ivory, fontFamily: fonts.body, fontSize: 16 },
  chipTextSelected: { color: colors.onyx, fontWeight: "600" },
  starsRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap" },
  starButton: { alignItems: "center", justifyContent: "center", minHeight: 44, minWidth: 44 },
  star: { color: colors.line, fontSize: 38, lineHeight: 44 },
  starActive: { color: colors.gold },
  starLabel: { color: colors.mute, fontFamily: fonts.body, fontSize: 15, marginLeft: 10 },
  checkRow: { alignItems: "flex-start", flexDirection: "row", gap: 12, marginTop: 4, marginBottom: 12, minHeight: 44 },
  checkBox: {
    alignItems: "center",
    backgroundColor: colors.field,
    borderColor: colors.gold,
    borderRadius: 4,
    borderWidth: 1,
    height: 24,
    justifyContent: "center",
    marginTop: 2,
    width: 24,
  },
  checkBoxChecked: { backgroundColor: colors.gold },
  checkMark: { color: colors.onyx, fontSize: 15, fontWeight: "700" },
  checkLabel: { color: colors.ivory, flex: 1, fontFamily: fonts.body, fontSize: type.body, lineHeight: 26 },
  optional: { color: colors.mute, fontFamily: fonts.body, fontSize: 15 },
  errorText: { color: colors.error, fontFamily: fonts.body, fontSize: type.small, marginTop: 6 },
  honeypot: { height: 0, left: -10000, opacity: 0, pointerEvents: "none", position: "absolute", width: 1 },
  privacyNotice: { marginBottom: 6, marginTop: 10 },
  privacyNote: { color: colors.mute, fontFamily: fonts.body, fontSize: type.small, lineHeight: 22 },
  submitButton: { alignSelf: "flex-start", borderRadius: radius.pill, marginTop: 16, overflow: "hidden" },
  submitFill: { alignItems: "center", justifyContent: "center", minHeight: 52, paddingHorizontal: 34 },
  submitDisabled: { opacity: 0.5 },
  submitText: {
    color: colors.onyx,
    fontFamily: fonts.heading,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.7,
    textAlign: "center",
  },
  statusText: { color: colors.error, fontFamily: fonts.body, fontSize: 15, lineHeight: 22, marginTop: 14 },
  thankYou: { alignItems: "center", paddingVertical: 28 },
  thankYouTitle: {
    color: colors.gold,
    fontFamily: fonts.heading,
    fontSize: 40,
    fontWeight: "700",
    lineHeight: 46,
  },
  thankYouText: {
    color: colors.ivory,
    fontFamily: fonts.body,
    fontSize: type.body,
    lineHeight: 26,
    marginTop: 12,
    textAlign: "center",
  },
  thankYouSignature: { color: colors.gold, fontFamily: fonts.body, fontSize: type.body, fontStyle: "italic", marginTop: 8 },
  secondaryButton: {
    alignItems: "center",
    borderColor: colors.gold,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 26,
    minHeight: 48,
    paddingHorizontal: 26,
  },
  secondaryButtonText: { color: colors.gold, fontFamily: fonts.body, fontSize: 16, fontWeight: "600" },
});
