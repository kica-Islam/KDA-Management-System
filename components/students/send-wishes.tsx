import { MessageCircle } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

/**
 * "Send wishes" (spec 11.3): opens WhatsApp with the ready message. Without a
 * number it is shown disabled, with the reason for screen readers.
 */
export function SendWishes({
  href,
  audience,
  name,
  size = "sm",
  className,
}: {
  href: string | null;
  audience: "student" | "guardian";
  name: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const label = audience === "guardian" ? `Send birthday wishes for ${name} to the family on WhatsApp` : `Send birthday wishes to ${name} on WhatsApp`;
  if (!href) {
    return (
      <button type="button" disabled className={cn(buttonClass("secondary", size), className)} title="No phone number on record">
        <MessageCircle aria-hidden="true" className="size-4" />
        Send wishes
        <span className="sr-only">: no phone number on record</span>
      </button>
    );
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`${label} (opens WhatsApp)`} className={cn(buttonClass("secondary", size), className)}>
      <MessageCircle aria-hidden="true" className="size-4" />
      Send wishes
    </a>
  );
}
