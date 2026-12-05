import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { nextBirthday, seoulToday, toIsoDate } from "@/lib/age";
import { fillBirthdayMessage, toNotificationSettings } from "@/lib/notification-settings";
import { whatsappDigits } from "@/lib/phone";
import { toOrganization } from "@/lib/settings";
import type { Database } from "@/lib/supabase/database.types";

type Client = SupabaseClient<Database>;

export type Wishes = { href: string | null; audience: "student" | "guardian"; message: string };

export type Birthday = {
  id: string;
  student_no: number;
  name: string;
  date: string;
  inDays: number;
  turns: number;
  wishes: Wishes;
};

export type WishTexts = { adult: string; child: string; school: string };

export async function loadWishTexts(supabase: Client): Promise<WishTexts> {
  const { data } = await supabase.from("settings").select("key, value").in("key", ["notifications", "organization"]);
  const byKey = new Map((data ?? []).map((r) => [r.key, r.value]));
  const n = toNotificationSettings(byKey.get("notifications"));
  return { adult: n.birthday_adult, child: n.birthday_child, school: toOrganization(byKey.get("organization")).name || "Darul-Arqam" };
}

/**
 * The WhatsApp link for "Send wishes" (spec 11.3): 18 or older → message A to
 * the student; under 18 → message B to the parent or guardian. The number is
 * the student's contact number (the family's for children); no number → no link.
 */
export function wishesFor(
  s: { first_name: string; phone: string | null; guardian_name: string | null },
  turns: number,
  texts: WishTexts,
): Wishes {
  const adult = turns >= 18;
  const message = fillBirthdayMessage(adult ? texts.adult : texts.child, {
    name: s.first_name,
    age: turns,
    guardian: s.guardian_name,
    school: texts.school,
  });
  const digits = whatsappDigits(s.phone);
  return {
    href: digits ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : null,
    audience: adult ? "student" : "guardian",
    message,
  };
}

/** Enrolled students with a birthday today or in the next `days` days, soonest first. */
export async function loadBirthdays(supabase: Client, days = 7): Promise<Birthday[]> {
  const [{ data }, texts] = await Promise.all([
    supabase
      .from("students")
      .select("id, student_no, first_name, last_name, date_of_birth, phone, guardian_name")
      .eq("status", "enrolled")
      .is("archived_at", null)
      .not("date_of_birth", "is", null)
      .limit(2000),
    loadWishTexts(supabase),
  ]);
  const today = seoulToday();
  const out: Birthday[] = [];
  for (const s of data ?? []) {
    const next = nextBirthday(s.date_of_birth, today);
    if (!next || next.inDays > days) continue;
    out.push({
      id: s.id,
      student_no: s.student_no,
      name: `${s.first_name} ${s.last_name}`,
      date: toIsoDate(next.date),
      inDays: next.inDays,
      turns: next.turns,
      wishes: wishesFor(s, next.turns, texts),
    });
  }
  return out.sort((a, b) => a.inDays - b.inDays || a.name.localeCompare(b.name));
}
