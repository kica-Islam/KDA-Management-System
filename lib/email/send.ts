import "server-only";
import { serverEnv } from "@/lib/env.server";

export type Email = { to: string[]; subject: string; html: string; text: string; replyTo?: string };

function mask(address: string): string {
  const [user, domain] = address.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 1)}***@${domain}`;
}

/**
 * Send through Resend when RESEND_API_KEY and EMAIL_FROM are set. Otherwise
 * the email is logged instead (full text in development; subject and masked
 * recipients in production, so no personal details land in the logs).
 * Never throws: a failed email must not fail the action that sent it.
 */
export async function sendEmail(email: Email): Promise<{ sent: boolean }> {
  const to = email.to.filter(Boolean);
  if (to.length === 0) return { sent: false };
  const { RESEND_API_KEY, EMAIL_FROM } = serverEnv();

  if (!RESEND_API_KEY || !EMAIL_FROM) {
    if (process.env.NODE_ENV === "production") {
      console.info("[email:not-configured]", { subject: email.subject, to: to.map(mask) });
    } else {
      console.info(
        `\n[email:log] (not sent: RESEND_API_KEY / EMAIL_FROM not set)\nTo: ${to.join(", ")}\nSubject: ${email.subject}\n\n${email.text}\n[email:end]\n`,
      );
    }
    return { sent: false };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: EMAIL_FROM,
        to,
        subject: email.subject,
        html: email.html,
        text: email.text,
        reply_to: email.replyTo,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("[email:error]", res.status, email.subject);
      return { sent: false };
    }
    return { sent: true };
  } catch (error) {
    console.error("[email:error]", email.subject, error instanceof Error ? error.message : "unknown");
    return { sent: false };
  }
}
