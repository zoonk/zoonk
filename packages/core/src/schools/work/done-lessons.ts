import { type Filter } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { listPersonIds } from "../people/person-ids";

/** Which of these lessons a student handed in. */
export async function readDoneLessons({
  db,
  lessons,
  personId,
  where,
}: {
  db: SchoolsDb;
  lessons: readonly { id: string }[];
  personId: string;
  /** Whose year or class the work is from, when it isn't all they ever did. */
  where?: Filter<"works">;
}): Promise<Set<string>> {
  const works = await db.query.works.findMany({
    columns: {},
    where: {
      ...where,
      assignment: { kind: "lesson", lessonId: { in: lessons.map(({ id }) => id) } },
      personId: { in: await listPersonIds(db, personId) },
      state: { ne: "started" },
    },
    with: { assignment: { columns: { lessonId: true } } },
  });

  return new Set(works.flatMap(({ assignment }) => assignment.lessonId ?? []));
}
