import { DoorOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DeleteRoomButton, RoomButton } from "@/components/classes/room-controls";
import { SectionHeader } from "@/components/shell/section-header";
import { Badge } from "@/components/ui/badge";
import { type Column, DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { loadRooms, type RoomRow } from "@/lib/classes";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Rooms · Classes" };

export default function RoomsPage() {
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader sectionSlug="classes" title="Rooms" subtitle="Classrooms used in the routine. A room used by a class cannot be deleted; mark it as not in use instead." actions={<RoomButton />} />
      <Suspense fallback={<div className="h-[320px] animate-pulse rounded-md bg-gray-100" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const rooms = await loadRooms(await createClient());
  const columns: Column<RoomRow>[] = [
    {
      key: "name",
      header: "Room",
      cell: (r) => (
        <span className="flex flex-col">
          <span className="font-medium text-gray-900">{r.name}</span>
          {r.note ? <span className="text-small text-gray-500">{r.note}</span> : null}
        </span>
      ),
    },
    { key: "seats", header: "Seats", align: "right", cell: (r) => r.capacity ?? "—" },
    {
      key: "classes",
      header: "Classes",
      align: "right",
      cell: (r) =>
        r.classes ? (
          <Link
            href={`/classes/routine?room=${r.id}`}
            className="-my-1 inline-flex h-8 min-w-8 items-center justify-end rounded-sm px-1.5 tabular hover:bg-primary-50 hover:text-primary-700 hover:underline"
            aria-label={`${r.classes} ${r.classes === 1 ? "class" : "classes"} in ${r.name}: open the routine`}
          >
            {r.classes}
          </Link>
        ) : (
          0
        ),
    },
    { key: "status", header: "Status", cell: (r) => (r.active ? <Badge tone="success">In use</Badge> : <Badge>Not in use</Badge>) },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      cell: (r) => (
        <span className="inline-flex gap-1">
          <RoomButton room={r} />
          <DeleteRoomButton room={r} />
        </span>
      ),
    },
  ];
  return (
    <DataTable
      caption="Rooms"
      columns={columns}
      rows={rooms}
      rowKey={(r) => r.id}
      empty={<EmptyState icon={DoorOpen} title="No rooms yet. Add the classrooms used for lessons." action={<RoomButton />} />}
    />
  );
}
