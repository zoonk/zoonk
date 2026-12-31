import "server-only";
import { sql } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { cacheTag } from "next/cache";
import { type ReadsOf } from "../access/in-schools";
import { readSharedLibrary } from "../access/shared-library";
import { isOwnTopics } from "../library/own-topics";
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

type Db = ReadsOf<"curriculumFrameworks">;

/** The frameworks a filter finds with what each has by subject and grade, whoever's they are. */
export async function listFrameworks(
  db: Db,
  where: { place?: { in: string[] }; publisherId?: { in: string[] }; schoolId: string },
): Promise<ListedFramework[]> {
  const frameworks = await db.query.curriculumFrameworks.findMany({
    columns: { id: true, name: true, place: true, publisherId: true },
    where,
  });

  const counts = (
    await db.execute<CurriculumCount & { frameworkId: string }>(sql`
    SELECT framework_id AS "frameworkId", grade, subject, count(*)::int AS items
    FROM curriculum_items, unnest(grade_keys) AS grade, unnest(subject_keys) AS subject
    WHERE is_teachable AND framework_id = ANY(${sql.param(frameworks.map(({ id }) => id))}::uuid[])
    GROUP BY framework_id, grade, subject`)
  ).rows;

  // The database would put a name in capitals first, such as "BNCC" before "Base".
  return frameworks
    .filter(({ publisherId }) => !isOwnTopics(publisherId))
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
