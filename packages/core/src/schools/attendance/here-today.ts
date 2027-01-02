import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { readSeenDays } from "./read-seen";

/** The attendance that has a child in the room today, to put right when somebody says they aren't at school. */
export const hereTodaySchema = z.object({
  classId: z.string(),
  className: z.string(),
  slot: z.int(),
});
type HereToday = z.output<typeof hereTodaySchema>;

/** Which of these children a class has today, by the id each is kept under now. */
export async function readHereToday({
  db,
  personIds,
  timeZone,
  today,
}: {
  db: SchoolsDb;
  personIds: readonly string[];
  timeZone: string;
  today: Date;
}): Promise<Map<string, HereToday>> {
  const seen = await readSeenDays({ day: today, db, personIds, timeZone });

  const rolls = [...seen].flatMap(([personId, { isHere, roll }]) =>
    isHere && roll ? [{ personId, ...roll }] : [],
  );

  const classes = await db.query.schoolClasses.findMany({
    columns: { id: true, name: true },
    where: { id: { in: rolls.map(({ classId }) => classId) } },
  });

  const nameOf = new Map(classes.map(({ id, name }) => [id, name]));

  return new Map(
    rolls.map(({ classId, personId, slot }) => [
      personId,
      { classId, className: nameOf.get(classId) ?? "", slot },
    ]),
  );
}
