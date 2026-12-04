import { Hammer } from "lucide-react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProfileShell } from "../profile-shell";

export const metadata: Metadata = { title: "Billing · Student" };

export default function StudentBillingPage({ params, searchParams }: PageProps<"/students/[id]/billing">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="billing">
      {() => (
        <Card>
          <EmptyState
            icon={Hammer}
            title={
              <>
                <span className="font-medium text-gray-900">Billing</span> is coming in Phase 3. Bills, payments, receipts and unpaid months for this student.
              </>
            }
          />
        </Card>
      )}
    </ProfileShell>
  );
}
