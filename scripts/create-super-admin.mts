/**
 * One-time setup: creates the first Super Admin.
 *
 *   node --env-file=.env.development.local scripts/create-super-admin.mts --email you@example.org --name "Full Name"
 *
 * That is kda-dev. For the live project see docs/SETUP.md §3 (a temporary
 * .env.live.local, deleted right after).
 *
 * Refuses to run when an active Super Admin already exists (add more from
 * Settings → Users & Roles). Prints a temporary password once; it must be
 * changed at first sign-in.
 */
import { randomInt } from "node:crypto";
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

function temporaryPassword(): string {
  const chars = Array.from({ length: 16 }, () => ALPHABET[randomInt(ALPHABET.length)]);
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join("")).join("-");
}

class SetupError extends Error {}

function fail(message: string): never {
  throw new SetupError(message);
}

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" } },
  });

  const email = values.email?.trim().toLowerCase();
  const fullName = values.name?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Give a valid --email, e.g. --email admin@example.org');
  if (!fullName) fail('Give the person\'s name, e.g. --name "Full Name"');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (use --env-file=.env.development.local).");

  const supabase = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { count, error: countError } = await supabase
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "super_admin")
    .eq("status", "active");
  if (countError) fail(`Could not read profiles: ${countError.message}`);
  if ((count ?? 0) > 0) fail("An active Super Admin already exists. Add more admins from Settings → Users & Roles.");

  const password = temporaryPassword();
  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { must_change_password: true },
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) fail(`Could not create the login: ${createError?.message ?? "unknown error"}`);

  const { error: profileError } = await supabase.from("profiles").insert({
    id: created.user.id,
    full_name: fullName,
    email,
    role: "super_admin",
  });
  if (profileError) {
    await supabase.auth.admin.deleteUser(created.user.id);
    fail(`Could not create the profile (login removed again): ${profileError.message}`);
  }

  await supabase.from("audit_log").insert({
    actor_id: null,
    action: "user.create",
    entity_type: "profile",
    entity_id: created.user.id,
    details: { email, full_name: fullName, role: "super_admin", via: "seed script" },
  });

  console.log(`
  ✓ Super Admin created: ${fullName} <${email}>

    Temporary password:  ${password}

    This is shown only once. Sign in at /login; you will be asked to choose
    your own password straight away.
  `);
}

try {
  await main();
} catch (error) {
  if (!(error instanceof SetupError)) throw error;
  console.error(`
✗ ${error.message}
`);
  process.exitCode = 1;
}
