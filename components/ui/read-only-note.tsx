import { Lock } from "lucide-react";
import type { ReactNode } from "react";

export function ReadOnlyNote({ children }: { children?: ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-sm border border-gray-200 bg-white px-3 py-2 text-small text-gray-600">
      <Lock aria-hidden="true" className="size-4 shrink-0 text-gray-500" />
      {children ?? "View only. A Super Admin can change these settings."}
    </p>
  );
}
