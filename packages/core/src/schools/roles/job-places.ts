import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";

/** Somebody with one subject in every class of a large school. */
const MOST_PLACES = 200;

const jobPlaceSchema = z.strictObject({
  classId: uuidSchema(),
  /** One subject of it. Null for the whole class: every subject that names nobody else. */
  classSubjectId: uuidSchema().nullable(),
});
export type JobPlace = z.output<typeof jobPlaceSchema>;

/** What a teacher or a substitute has at a school. */
export const jobPlacesSchema = z.array(jobPlaceSchema).max(MOST_PLACES);

type KeptPlace =
  | { classId: string; reach: "schoolClass" }
  | { classSubjectId: string; reach: "classSubject" };

/** How each place is kept in a role, once every one of them is really there. */
export async function findPlaces({
  db,
  places,
}: {
  db: SchoolsDb;
  places: readonly JobPlace[];
}): Promise<KeptPlace[]> {
  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true },
    where: { id: { in: places.map(({ classId }) => classId) } },
    with: { subjects: { columns: { id: true } } },
  });

  const found = places.flatMap(({ classId, classSubjectId }): KeptPlace[] => {
    const subjects = classes.find(({ id }) => id === classId)?.subjects;

    if (classSubjectId === null) {
      return subjects ? [{ classId, reach: "schoolClass" }] : [];
    }

    return subjects?.some(({ id }) => id === classSubjectId)
      ? [{ classSubjectId, reach: "classSubject" }]
      : [];
  });

  return places.length > 0 && found.length === places.length ? found : refuse("noClass");
}
