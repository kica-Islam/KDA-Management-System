import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({ icon: Icon, title, action }: { icon: LucideIcon; title: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <Icon aria-hidden="true" className="size-10 text-gray-400" strokeWidth={1.75} />
      <p className="max-w-md text-body text-gray-600">{title}</p>
      {action}
    </div>
  );
}
