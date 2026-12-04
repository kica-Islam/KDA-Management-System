import { Hammer } from "lucide-react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ProfileShell } from "../profile-shell";

export const metadata: Metadata = { title: "Attendance · Student" };

export default function StudentAttendancePage({ params, searchParams }: PageProps<"/students/[id]/attendance">) {
  return (
    <ProfileShell params={params} searchParams={searchParams} tab="attendance">
      {() => (
        <Card>
          <EmptyState
            icon={Hammer}
            title={
              <>
                <span className="font-medium text-gray-900">Attendance</span> is coming in Phase 4. Class attendance and absence alerts for this student.
              </>
            }
          />
        </Card>
      )}
    </ProfileShell>
  );
}
