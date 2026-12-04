"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { TempPassword } from "./actions";

/** Shows a temporary password once. It is never stored or shown again. */
export function TempPasswordDialog({ value, onClose }: { value: TempPassword | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value.password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog
      open={value !== null}
      onClose={() => {
        setCopied(false);
        onClose();
      }}
      title="Temporary password"
      description={value ? `For ${value.name} (${value.email})` : undefined}
      footer={
        <Button
          onClick={() => {
            setCopied(false);
            onClose();
          }}
        >
          Done
        </Button>
      }
    >
      {value ? (
        <div className="flex flex-col gap-4 text-body text-gray-700">
          <div className="flex items-center gap-2 rounded-sm border border-gray-300 bg-gray-50 p-2 pl-3">
            <code className="min-w-0 flex-1 font-mono text-[15px] tracking-wide break-all text-gray-900 select-all">
              {value.password}
            </code>
            <Button
              variant="secondary"
              size="sm"
              onClick={copy}
              icon={copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
            >
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <p role="status" className="sr-only">
            {copied ? "Password copied" : ""}
          </p>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-small text-gray-600">
            <li>This is the only time it is shown. Copy it now.</li>
            <li>Share it privately, in person or by a direct message, never in a group chat.</li>
            <li>They must choose their own password the first time they sign in.</li>
          </ul>
        </div>
      ) : null}
    </Dialog>
  );
}
