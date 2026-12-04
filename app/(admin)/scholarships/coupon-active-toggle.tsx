"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { setCouponActive } from "./actions";

/** Activate or deactivate a coupon. Deactivating stops new uses; students who already used it keep the discount. */
export function CouponActiveToggle({ id, code, active }: { id: string; code: string; active: boolean }) {
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <Button
      variant="secondary"
      size="sm"
      pending={pending}
      aria-label={`${active ? "Deactivate" : "Activate"} coupon ${code}`}
      onClick={() =>
        startTransition(async () => {
          const result = await setCouponActive(id, !active);
          if (!result.ok) return toast.error(result.error);
          toast.success(result.message ?? "Saved.");
          router.refresh();
        })
      }
    >
      {active ? "Deactivate" : "Activate"}
    </Button>
  );
}
