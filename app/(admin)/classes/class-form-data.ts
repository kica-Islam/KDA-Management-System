import "server-only";
import type { CourseOpt, Option } from "@/components/classes/class-form";
import { loadRooms } from "@/lib/classes";
import { loadCourses } from "@/lib/courses";
import type { createClient } from "@/lib/supabase/server";
import { loadTeacherOptions } from "@/lib/teachers";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * Choices for the class form: active courses, teachers and rooms. A class's
 * current course, teacher or room stays listed even if no longer active.
 */
export async function loadClassFormData(supabase: Client, keep: { teacherId?: string | null; roomId?: string | null; courseId?: string } = {}) {
  const [active, everyCourse, teachers, rooms] = await Promise.all([
    loadCourses(supabase),
    keep.courseId ? loadCourses(supabase, { includeInactive: true }) : null,
    loadTeacherOptions(supabase, { includeInactive: true }),
    loadRooms(supabase),
  ]);
  const courses = [...active];
  const current = everyCourse?.find((c) => c.id === keep.courseId);
  if (current && !courses.some((c) => c.id === current.id)) courses.push(current);
  return {
    courses: courses.map<CourseOpt>((c) => ({ id: c.id, name: c.name, tracks: c.tracks.map((t) => ({ id: t.id, name: t.name })) })),
    teachers: teachers
      .filter((t) => t.active || t.id === keep.teacherId)
      .map<Option & { note?: string }>((t) => ({ id: t.id, name: t.name, note: t.active ? undefined : "inactive" })),
    rooms: rooms
      .filter((r) => r.active || r.id === keep.roomId)
      .map((r) => ({ id: r.id, name: r.active ? r.name : `${r.name} (not in use)`, capacity: r.capacity })),
  };
}
