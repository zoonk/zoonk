import "server-only";
import { openOn } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";

/** Who studies there today. A child in two classes counts once. */
export async function countStudents(schoolId: string): Promise<number> {
  const count = await workInSchool(schoolId, ({ db, school }) =>
    db.enrollment.count({
      where: { ...openOn({ now: new Date(), schools: [school] }), kind: "main" },
    }),
  );

  return count ?? 0;
}
