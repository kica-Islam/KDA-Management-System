import {
  ArrowLeftRight,
  Banknote,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CirclePause,
  GraduationCap,
  Landmark,
  type LucideIcon,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { type BillStatus, billStatus } from "@/lib/billing";

const STATUS_ICON: Record<BillStatus | "stopped", LucideIcon> = {
  paid: CircleCheck,
  partly_paid: CircleDashed,
  unpaid: CircleAlert,
  waived: CircleMinus,
  scholarship: GraduationCap,
  stopped: CirclePause,
};

/** Billing month status with its icon (DESIGN.md: billing badges carry an icon). */
export function BillStatusBadge({ status }: { status: string | null | undefined }) {
  if (status === "stopped") {
    return (
      <Badge tone="neutral" icon={<CirclePause aria-hidden="true" className="size-3" />}>
        Stopped
      </Badge>
    );
  }
  const meta = billStatus(status);
  const Icon = STATUS_ICON[(status ?? "unpaid") as BillStatus] ?? CircleAlert;
  return (
    <Badge tone={meta.tone} icon={<Icon aria-hidden="true" className="size-3" />}>
      {meta.label}
    </Badge>
  );
}

function methodIcon(method: string) {
  const m = method.toLowerCase();
  const props = { "aria-hidden": true, className: "size-3" } as const;
  if (m.includes("cash")) return <Banknote {...props} />;
  if (m.includes("transfer")) return <ArrowLeftRight {...props} />;
  if (m.includes("bank") || m.includes("deposit")) return <Landmark {...props} />;
  return <Wallet {...props} />;
}

/** Payment method: neutral badge with its own icon, no color coding. */
export function MethodBadge({ method }: { method: string }) {
  return (
    <Badge tone="neutral" icon={methodIcon(method)}>
      {method}
    </Badge>
  );
}
