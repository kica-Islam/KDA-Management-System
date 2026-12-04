"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type ActionResult, dbErrorMessage, fail, ok, zodFieldErrors } from "@/lib/action-result";
import { seoulToday, toIsoDate } from "@/lib/age";
import { findCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type CreatedCoupon = { code: string; occasion: string };

const wholeNumber = (message: string) =>
  z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s,₩%]/g, ""))
    .refine((v) => /^\d{1,8}$/.test(v), message)
    .transform(Number);

const couponSchema = z
  .object({
    occasion: z.string().trim().min(1, "Give the occasion, e.g. Ramadan 2027 Zakat.").max(120, "Use 120 characters or fewer."),
    course_id: z.union([z.literal("all"), z.uuid("Choose a course.")], { message: "Choose a course or All courses." }),
    kind: z.enum(["percent", "fixed"], { message: "Choose percentage or fixed amount." }),
    value: wholeNumber("Enter a whole number."),
    fund: z.enum(["zakat", "special"], { message: "Choose the fund." }),
    expires_on: z
      .string()
      .trim()
      .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose a date.")
      .refine((v) => v === "" || v >= toIsoDate(seoulToday()), "The expiry date cannot be in the past."),
    usage_limit: wholeNumber("Enter a whole number.").pipe(
      z.number().min(1, "At least 1 use.").max(10_000, "At most 10,000 uses."),
    ),
    description: z.string().trim().max(500, "Use 500 characters or fewer."),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "percent" && (v.value < 1 || v.value > 100)) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "A percentage must be between 1 and 100." });
    }
    if (v.kind === "fixed" && (v.value < 1 || v.value > 10_000_000)) {
      ctx.addIssue({ code: "custom", path: ["value"], message: "A fixed discount must be between ₩1 and ₩10,000,000." });
    }
  });

export async function createCoupon(
  _prev: ActionResult<CreatedCoupon> | null,
  formData: FormData,
): Promise<ActionResult<CreatedCoupon>> {
  if (!(await findCurrentAdmin())) return fail("Your session has ended. Sign in again.");
  const raw = Object.fromEntries(
    ["occasion", "course_id", "kind", "value", "fund", "expires_on", "usage_limit", "description"].map((k) => [
      k,
      String(formData.get(k) ?? ""),
    ]),
  );
  const parsed = couponSchema.safeParse(raw);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error));
  const v = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_coupon", {
    p_occasion: v.occasion,
    p_course_id: (v.course_id === "all" ? null : v.course_id) as string,
    p_kind: v.kind,
    p_value: v.value,
    p_fund: v.fund,
    p_expires_on: (v.expires_on || null) as string,
    p_usage_limit: v.usage_limit,
    p_description: v.description || (null as unknown as string),
  });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/scholarships", "layout");
  return ok({ code: data.code, occasion: data.occasion }, "Coupon created.");
}

export async function setCouponActive(id: string, active: boolean): Promise<ActionResult> {
  if (!(await findCurrentAdmin())) return fail("Your session has ended. Sign in again.");
  if (!z.uuid().safeParse(id).success) return fail("Coupon not found.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_coupon_active", { p_id: id, p_active: active });
  if (error) return fail(dbErrorMessage(error));
  revalidatePath("/scholarships", "layout");
  return ok(undefined, active ? "Coupon activated." : "Coupon deactivated. It can no longer be used.");
}
