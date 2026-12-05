import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";

const PUBLIC_PATHS = ["/login"];
const TOKEN_ROUTES = ["/api/cron/", "/api/backup/"]; // protected by their own bearer tokens
// Public pages for families: no session needed, and signed-in admins may view them too.
const PASS_THROUGH = ["/auth/signout", "/enroll"];
const PASSWORD_PATH = "/account/password";

function matches(pathname: string, prefixes: string[]) {
  return prefixes.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}

/**
 * Refreshes the Supabase session cookie on every request and keeps signed-out
 * visitors on the login page. Role checks happen again in the data layer and RLS.
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (matches(pathname, TOKEN_ROUTES) || matches(pathname, PASS_THROUGH)) {
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Verifies the JWT (against JWKS) and refreshes it when needed.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const redirectTo = (path: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  const isPublic = matches(pathname, PUBLIC_PATHS);

  if (!claims) {
    if (isPublic) return response;
    const next = pathname === "/" ? "" : `${pathname}${search}`;
    return redirectTo("/login", next ? { next } : undefined);
  }

  if (isPublic) {
    return redirectTo("/dashboard");
  }

  const mustChange = (claims.app_metadata as { must_change_password?: boolean } | undefined)
    ?.must_change_password;
  if (mustChange && pathname !== PASSWORD_PATH) {
    return redirectTo(PASSWORD_PATH);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)",
  ],
};
