import "server-only";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheTag } from "next/cache";
import { type SchoolsDb } from "../access/in-schools";
import { readSharedLibrary } from "../access/shared-library";
import { type CurriculumCount } from "./curriculum-count";

export const CURRICULA_TAG = "school-curricula";

export type ListedFramework = {
  counts: CurriculumCount[];
  /** Its row, which a course names. */
  id: string;
  name: string;
  place: string | null;
  /** The publisher's own id, which a year's rules name. */
  publisherId: string;
};

type Db = Pick<SchoolsDb, "$queryRaw" | "curriculumFramework">;

/** The frameworks a filter finds with what each has by subject and grade, whoever's they are. */
export async function listFrameworks(
  db: Db,
  where: { place?: { in: string[] }; publisherId?: { in: string[] }; schoolId: string },
): Promise<ListedFramework[]> {
  const frameworks = await db.curriculumFramework.findMany({
    select: { id: true, name: true, place: true, publisherId: true },
    where,
  });

  const counts = await db.$queryRaw<(CurriculumCount & { frameworkId: string })[]>`
    SELECT framework_id AS "frameworkId", grade, subject, count(*)::int AS items
    FROM curriculum_items, unnest(grade_keys) AS grade, unnest(subject_keys) AS subject
    WHERE is_teachable AND framework_id = ANY(${frameworks.map(({ id }) => id)}::uuid[])
    GROUP BY framework_id, grade, subject`;

  // The database would put a name in capitals first, such as "BNCC" before "Base".
  return frameworks
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .map((framework) => ({
      ...framework,
      counts: counts
        .filter(({ frameworkId }) => frameworkId === framework.id)
        .map(({ grade, items, subject }) => ({ grade, items, subject })),
    }));
}

/** The official curricula of a place and of the country it's in. */
export async function listPlaceCurricula(place: string): Promise<ListedFramework[]> {
  "use cache";
  cacheTag(CURRICULA_TAG);

  const [country = place] = place.split("-", 1);

  return readSharedLibrary((db) =>
    listFrameworks(db, { place: { in: [country, place] }, schoolId: SHARED_LIBRARY }),
  );
}

/** Official curricula by the publisher's ids. Pass them in order, so one page asks once. */
export async function getSharedCurricula(publisherIds: string[]): Promise<ListedFramework[]> {
  "use cache";
  cacheTag(CURRICULA_TAG);

  return publisherIds.length === 0
    ? []
    : readSharedLibrary((db) =>
        listFrameworks(db, { publisherId: { in: publisherIds }, schoolId: SHARED_LIBRARY }),
      );
}
