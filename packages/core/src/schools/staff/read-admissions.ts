import "server-only";
import { type School, db } from "@zoonk/db";
import { listGradesLetIn } from "../access/lets-in";
import { workInSchool } from "../access/work-in-school";
import { getMailDomain } from "../alone/school-address";
import { isForGrownUps } from "../places/grown-ups";
import { findSchoolPlace } from "../schools/school-place";

export type DomainMatch = "noAddress" | "other" | "same";

/** Whether the teacher's address is at the domain our list has for the school they picked. */
function matchDomain(email: string | null, listed: string | null | undefined): DomainMatch {
  if (!email || !listed) {
    return "noAddress";
  }

  return getMailDomain(email) === getMailDomain(listed) ? "same" : "other";
}

/** The grades of its classes and how many of each, with those too young to get in. Nothing of who is in them. */
async function readGrades(schoolId: string) {
  const read = await workInSchool(schoolId, async ({ db: client, school }) => {
    const classes = await client.query.schoolClasses.findMany({
      columns: { gradeKeys: true },
      where: { year: { state: "open" } },
    });

    const names = new Map(
      findSchoolPlace(school)
        .stages.flatMap(({ grades }) => grades)
        .map(({ key, name }) => [key, name.en ?? key]),
    );

    const letIn = listGradesLetIn({ ...school, admitsStudents: true });
    const byGrade = Map.groupBy(classes, ({ gradeKeys }) => gradeKeys.join(" "));

    return {
      grades: [...byGrade.values()].map((alike) => {
        const [{ gradeKeys } = { gradeKeys: [] }] = alike;

        return {
          classes: alike.length,
          isOldEnough: letIn === null || gradeKeys.every((key) => letIn.includes(key)),
          name: gradeKeys.map((key) => names.get(key) ?? key).join(", "),
        };
      }),
      isForGrownUps: isForGrownUps(school.settings.place),
    };
  });

  return read ?? { grades: [], isForGrownUps: false };
}

/** What a teacher alone asked our team, with everything we have to check it against. */
export async function readAdmissions({ id: schoolId }: Pick<School, "id">) {
  const rows = await db.query.schoolAdmissions.findMany({
    orderBy: { createdAt: "desc" },
    // One nobody agreed to was only started.
    where: { acceptedAt: { isNotNull: true }, schoolId },
    with: { officialSchool: true },
  });

  if (rows.length === 0) {
    return [];
  }

  const [about, staff] = await Promise.all([
    readGrades(schoolId),
    db.query.users.findMany({
      columns: { id: true, name: true },
      where: { id: { in: rows.flatMap(({ checkedById }) => checkedById ?? []) } },
    }),
  ]);

  return rows.map(({ checkedById, officialSchool, ...row }) => ({
    ...row,
    ...about,
    checkedBy: staff.find(({ id }) => id === checkedById)?.name ?? null,
    domain: matchDomain(row.email, officialSchool?.email),
    official: officialSchool,
  }));
}

export type SeenAdmission = Awaited<ReturnType<typeof readAdmissions>>[number];
