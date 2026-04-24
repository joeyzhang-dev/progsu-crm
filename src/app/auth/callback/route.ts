import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

// Fail-closed when ALLOWED_EMAILS is empty unless ALLOW_ALL=true is set.
const allowAll = process.env.ALLOW_ALL === "true";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const email = user?.email?.toLowerCase();
      const authorized =
        allowedEmails.length > 0
          ? !!email && allowedEmails.includes(email)
          : allowAll;

      if (!authorized) {
        await supabase.auth.signOut();
        return NextResponse.redirect(`${origin}/login?error=unauthorized`);
      }

      return NextResponse.redirect(`${origin}/contacts`);
    }
  }

  return NextResponse.redirect(`${origin}/login`);
}
