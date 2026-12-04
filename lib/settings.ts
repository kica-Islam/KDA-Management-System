import { z } from "zod";

const text = (max: number) => z.string().trim().max(max, `Use ${max} characters or fewer.`);
const optionalUrl = text(200).refine(
  (v) => v === "" || /^(https?:\/\/)?[^\s/$.?#].[^\s]*$/i.test(v),
  "Enter a web address, e.g. www.example.com.",
);

export const organizationSchema = z.object({
  name: text(120).min(1, "Enter the school name."),
  name_arabic: text(80),
  parent_organization: text(160),
  parent_organization_korean: text(160),
  phone: text(40).min(1, "Enter a phone number."),
  email: z.union([z.literal(""), z.email("Enter a valid email address.").max(254)]),
  website: optionalUrl,
  whatsapp: text(40),
  facebook: optionalUrl,
  address: text(300).min(1, "Enter the address."),
  address_english: text(300),
  receipt_footer: text(500),
});

export type Organization = z.infer<typeof organizationSchema>;

export const EMPTY_ORGANIZATION: Organization = {
  name: "",
  name_arabic: "",
  parent_organization: "",
  parent_organization_korean: "",
  phone: "",
  email: "",
  website: "",
  whatsapp: "",
  facebook: "",
  address: "",
  address_english: "",
  receipt_footer: "",
};

/** Read stored JSON into the full shape, ignoring unknown keys and filling gaps. */
export function toOrganization(value: unknown): Organization {
  const source = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const out = { ...EMPTY_ORGANIZATION };
  for (const key of Object.keys(out) as (keyof Organization)[]) {
    const v = source[key];
    if (typeof v === "string") out[key] = v;
  }
  return out;
}

export type AdmissionFee = { amount: number; includes: string[] };
export type TransportSetting = { monthly_fee: number; free_conditions: string[] };

export function toAdmissionFee(value: unknown): AdmissionFee {
  const v = (value ?? {}) as Partial<AdmissionFee>;
  return {
    amount: typeof v.amount === "number" ? v.amount : 0,
    includes: Array.isArray(v.includes) ? v.includes.filter((i): i is string => typeof i === "string") : [],
  };
}

export function toTransport(value: unknown): TransportSetting {
  const v = (value ?? {}) as Partial<TransportSetting>;
  return {
    monthly_fee: typeof v.monthly_fee === "number" ? v.monthly_fee : 0,
    free_conditions: Array.isArray(v.free_conditions)
      ? v.free_conditions.filter((i): i is string => typeof i === "string")
      : [],
  };
}
