import "server-only";
import { EMAIL_LOGO_URL, LOGO_ALT } from "@/lib/brand";
import { formatWon } from "@/lib/format";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

type Row = [label: string, value: string];

function layout(title: string, intro: string, rows: Row[], outro: string[], footer: string): string {
  const tableRows = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:6px 12px 6px 0;color:#4b5563;vertical-align:top;white-space:nowrap">${esc(label)}</td><td style="padding:6px 0;color:#111827">${esc(value)}</td></tr>`,
    )
    .join("");
  return `<!doctype html><html><body style="margin:0;background:#f7f8fa;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#111827">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="text-align:center;margin:0 0 16px"><img src="${EMAIL_LOGO_URL}" width="72" height="72" alt="${esc(LOGO_ALT)}" style="display:inline-block;width:72px;height:72px;border:0;border-radius:36px;font-size:14px;line-height:20px;font-weight:bold;color:#0f2536"></div>
<div style="background:#ffffff;border:1px solid #e5e7eb;border-radius:10px;padding:24px">
<h1 style="margin:0 0 8px;font-size:20px;line-height:28px;color:#0f2536">${esc(title)}</h1>
<p style="margin:0 0 16px">${esc(intro)}</p>
<table role="presentation" style="border-collapse:collapse;width:100%">${tableRows}</table>
${outro.map((p) => `<p style="margin:16px 0 0">${esc(p)}</p>`).join("")}
</div>
<p style="margin:16px 0 0;font-size:12px;line-height:16px;color:#6b7280;text-align:center">${esc(footer)}</p>
</div></body></html>`;
}

function asText(title: string, intro: string, rows: Row[], outro: string[], footer: string): string {
  const width = Math.max(...rows.map(([l]) => l.length));
  return [
    title,
    "",
    intro,
    "",
    ...rows.map(([l, v]) => `${l.padEnd(width)}  ${v}`),
    ...outro.flatMap((p) => ["", p]),
    "",
    "—",
    footer,
  ].join("\n");
}

export type SchoolInfo = { name: string; phone: string; email: string; website: string };

export type ConfirmationData = {
  studentName: string;
  course: string;
  classesPerWeek: number;
  days: string;
  time: string;
  teacherPref: string;
  monthlyFee: number;
  standardFee: number;
  admissionFee: number;
  admissionIncludes: string;
  couponApplied: boolean;
  transport: boolean;
  outcome: string;
};

/** Confirmation to the family (spec 4.4 step 2). */
export function confirmationEmail(data: ConfirmationData, school: SchoolInfo) {
  const title = "We received your application";
  const intro = `Assalamu alaikum. Thank you for applying to ${school.name}. Here is a summary of what you sent. Our team will contact you to confirm the class and schedule.`;
  const rows: Row[] = [
    ["Student", data.studentName],
    ["Course", data.course],
    ["Classes per week", String(data.classesPerWeek)],
    ["Preferred days", data.days],
    ["Preferred time", data.time],
    ["Teacher preference", data.teacherPref],
    [
      "Monthly tuition",
      data.couponApplied && data.monthlyFee !== data.standardFee
        ? `${formatWon(data.monthlyFee)} (regular ${formatWon(data.standardFee)}, with scholarship coupon)`
        : formatWon(data.monthlyFee),
    ],
  ];
  if (data.admissionFee > 0) {
    rows.push(["Admission fee", `${formatWon(data.admissionFee)}, includes ${data.admissionIncludes}`]);
    rows.push(["First payment", formatWon(data.admissionFee + data.monthlyFee)]);
  }
  if (data.transport) rows.push(["School transport", "Requested. Free under special conditions; otherwise the school will confirm the monthly fee."]);
  const outro = [
    "There is nothing to pay online. The school will tell you how and when to pay.",
    `Questions? Call ${school.phone}${school.email ? ` or reply to ${school.email}` : ""}.`,
  ];
  const footer = `${school.name}${school.website ? ` · ${school.website}` : ""}`;
  return {
    subject: `Application received: ${data.studentName}`,
    html: layout(title, intro, rows, outro, footer),
    text: asText(title, intro, rows, outro, footer),
  };
}

export type AdminNoticeData = { headline: string; rows: Row[]; profileUrl: string | null };

/** Full details to the admins (spec 4.4 step 3). */
export function adminNoticeEmail(data: AdminNoticeData, school: SchoolInfo) {
  const intro = "A new enrollment form was submitted on the website.";
  const outro = data.profileUrl ? [`Open the student profile: ${data.profileUrl}`] : [];
  const footer = `${school.name} · KDA Management System`;
  return {
    subject: data.headline,
    html: layout(data.headline, intro, data.rows, outro, footer),
    text: asText(data.headline, intro, data.rows, outro, footer),
  };
}

export type ReceiptEmailData = {
  receiptNo: string;
  kind: "payment" | "refund";
  payerName: string;
  paidOn: string;
  method: string;
  reference: string | null;
  amount: number;
  months: { label: string; allocated: number; balance: number }[];
  outstanding: number;
  receivedBy: string | null;
  footerNote: string;
};

/** A payment receipt to the family (spec 8.8). Amounts come from the database. */
export function receiptEmail(data: ReceiptEmailData, school: SchoolInfo) {
  const refund = data.kind === "refund";
  const title = refund ? `Refund ${data.receiptNo}` : `Receipt ${data.receiptNo}`;
  const intro = refund
    ? `Assalamu alaikum. This confirms a refund from ${school.name}.`
    : `Assalamu alaikum. Thank you. ${school.name} received your payment. JazakAllahu khayran.`;
  const rows: Row[] = [
    [refund ? "Refund no." : "Receipt no.", data.receiptNo],
    ["Date", data.paidOn],
    ["Student", data.payerName],
    ...data.months.map(
      (m): Row => [m.label, `${formatWon(Math.abs(m.allocated))}${m.balance > 0 ? ` (still owed ${formatWon(m.balance)})` : ""}`],
    ),
    [refund ? "Amount refunded" : "Amount paid", formatWon(Math.abs(data.amount))],
    ["Method", data.reference ? `${data.method} (${data.reference})` : data.method],
  ];
  if (!refund) rows.push(["Balance remaining", formatWon(data.outstanding)]);
  if (data.receivedBy) rows.push([refund ? "Recorded by" : "Received by", data.receivedBy]);
  const outro = [
    ...(data.footerNote ? [data.footerNote] : []),
    `Questions? Call ${school.phone}${school.email ? ` or reply to ${school.email}` : ""}.`,
  ];
  const footer = `${school.name}${school.website ? ` · ${school.website}` : ""}`;
  return {
    subject: `${title}: ${data.payerName}`,
    html: layout(title, intro, rows, outro, footer),
    text: asText(title, intro, rows, outro, footer),
  };
}
