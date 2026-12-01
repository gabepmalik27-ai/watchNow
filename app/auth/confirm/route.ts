import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { createSupabaseServerClient } from "@/lib/supabase-server";

const OTP_TYPES: readonly EmailOtpType[] = ["recovery", "signup", "invite", "magiclink", "email_change", "email"];

/**
 * GET /auth/confirm: where Supabase's emailed links land (password reset
 * today). Trades the link for a session, then goes to ?next= (same-origin
 * only). Handles both link styles:
 *   ?code=…                     the default template (PKCE; needs the same browser)
 *   ?token_hash=…&type=recovery a custom template (works in any browser)
 * A bad or expired link goes back to /forgot-password?expired=1.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = OTP_TYPES.find((t) => t === params.get("type"));

  const supabase = await createSupabaseServerClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  }

  return NextResponse.redirect(new URL(ok ? next : "/forgot-password?expired=1", request.url));
}
