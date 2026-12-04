import type { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

const REASONS = new Set(["no-access", "password-changed"]);

/** Signs out and returns to the login page, e.g. when an account lost access mid-session. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  const reason = request.nextUrl.searchParams.get("reason");
  const location = reason && REASONS.has(reason) ? `/login?reason=${reason}` : "/login";
  // Relative Location: the server's own URL can be its bind address (e.g. 0.0.0.0).
  return new Response(null, { status: 303, headers: { Location: location, "Cache-Control": "no-store" } });
}
