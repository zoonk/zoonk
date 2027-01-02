import { eq, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";

/** A student's place in a class ended long ago. */
export function leaveClass({ enrollmentId, schoolId }: { enrollmentId: string; schoolId: string }) {
  return workInSchool(schoolId, ({ db }) =>
    db
      .update(tables.enrollments)
      .set({ endsOn: new Date("2026-01-01") })
      .where(eq(tables.enrollments.id, enrollmentId)),
  );
}
