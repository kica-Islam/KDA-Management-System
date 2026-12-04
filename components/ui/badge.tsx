import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "success" | "warning" | "danger" | "info" | "violet" | "neutral" | "accent" | "primary";

const tones: Record<BadgeTone, string> = {
  success: "bg-success-bg text-success-text",
  warning: "bg-warning-bg text-warning-text",
  danger: "bg-danger-bg text-danger-text",
  info: "bg-info-bg text-info-text",
  violet: "bg-violet-bg text-violet-text",
  neutral: "bg-gray-100 text-gray-700",
  accent: "bg-accent-100 text-accent-700",
  primary: "bg-primary-100 text-primary-700",
};

export function Badge({
  tone = "neutral",
  icon,
  outlined,
  children,
  className,
}: {
  tone?: BadgeTone;
  icon?: ReactNode;
  outlined?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-caption whitespace-nowrap",
        outlined ? "border border-gray-300 bg-white text-gray-700" : tones[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
