"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

/** Copies text to the clipboard; the label tells screen readers what is copied. */
export function CopyButton({
  text,
  label,
  size = "icon",
  children,
}: {
  text: string;
  label: string;
  size?: "icon" | "sm" | "md";
  children?: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const Icon = copied ? Check : Copy;
  return (
    <Button
      type="button"
      variant={size === "icon" ? "ghost" : "secondary"}
      size={size}
      aria-label={size === "icon" ? label : undefined}
      title={label}
      icon={<Icon aria-hidden="true" className="size-4" />}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          toast.success("Copied.");
          setTimeout(() => setCopied(false), 2000);
        } catch {
          toast.error("Could not copy. Select the text and copy it instead.");
        }
      }}
    >
      {size === "icon" ? null : (children ?? "Copy")}
    </Button>
  );
}
