import type { Metadata } from "next";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { ResetPasswordClient } from "./reset-password-client";

export const metadata: Metadata = {
  title: "Choose a new password · WatchNow",
};

/**
 * Reached from a reset link via /auth/confirm, which has already signed the
 * user in. Without a session the link didn't work, so offer a new one.
 */
export default async function ResetPasswordPage() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return <ResetPasswordClient signedIn={Boolean(data.user)} />;
}
