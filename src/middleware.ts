import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const allowedEmails = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

// Fail-closed by default when ALLOWED_EMAILS is empty. Set ALLOW_ALL=true
// in env to explicitly admit any authenticated Google account (dev/test only).
const allowAll = process.env.ALLOW_ALL === "true";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Redirect unauthenticated users to login (except login and auth routes)
  if (
    !user &&
    !request.nextUrl.pathname.startsWith("/login") &&
    !request.nextUrl.pathname.startsWith("/auth")
  ) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Authorization check for authenticated users:
  //   - ALLOWED_EMAILS populated: enforce allowlist.
  //   - ALLOWED_EMAILS empty + ALLOW_ALL=true: admit any authenticated user.
  //   - ALLOWED_EMAILS empty + ALLOW_ALL unset: fail closed, reject everyone.
  if (user) {
    const email = user.email?.toLowerCase();
    const authorized =
      allowedEmails.length > 0
        ? !!email && allowedEmails.includes(email)
        : allowAll;

    if (!authorized) {
      const redirectUrl = new URL("/login?error=unauthorized", request.url);
      const redirectResponse = NextResponse.redirect(redirectUrl);
      request.cookies.getAll().forEach((cookie) => {
        if (cookie.name.includes("supabase")) {
          redirectResponse.cookies.delete(cookie.name);
        }
      });
      return redirectResponse;
    }
  }

  // Redirect authenticated users away from login
  if (user && request.nextUrl.pathname.startsWith("/login")) {
    return NextResponse.redirect(new URL("/contacts", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
