import { createClient } from "@supabase/supabase-js";

const databaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publicKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

const isSecureUrl = (value: string | undefined) => {
  if (!value) return false;

  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

export const supabase =
  isSecureUrl(databaseUrl) && publicKey
    ? createClient(databaseUrl as string, publicKey)
    : null;