import "server-only";
import { createHash } from "node:crypto";
import { type Absence, type Filter, asc, desc } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { getFullName } from "../day/shown-name";
import { readStory } from "./absence-story";
import { WITH_PLACES, findPlaceOn } from "./find-place-on";
import { findCalls } from "./plan-alarm";
import { listWaiting } from "./waiting-absences";

/** Another one once anything is said or done about any of them, or a call is over. */
function toRevision({
  cases,
  now,
}: {
  cases: readonly Pick<Absence, "id" | "story">[];
  now: Date;
}): string {
  const standing = cases.map(({ id, story: stored }) => {
    const story = readStory(stored);
    return [id, story.length, findCalls({ now, story }).length];
  });

  return createHash("sha256").update(JSON.stringify(standing)).digest("base64url");
}

/**
 * Whether a child is missing right now, for the frame of whoever answers for the school. It rings on every open
 * page of theirs, so it's asked often and answers little.
 */
export const seeAlarms = defineSchoolRead({
  area: "attendance",
  input: z.strictObject({ schoolId: uuidSchema() }),
  isOnPhone: true,
  name: "seeAlarms",
  output: z.object({
    alarms: z.array(
      z.object({
        absenceId: z.string(),
        className: z.string().nullable(),
        isTaken: z.boolean(),
        name: z.string(),
        personId: z.string(),
      }),
    ),
    /** Whom it's about, when only one waits: whoever answers reads who before they open anything. */
    only: z.object({ className: z.string().nullable(), name: z.string() }).nullable(),
    /** Changes with anything the pages about them show, so an open one knows when to read them again. */
    revision: z.string(),
    /**
     * Children whose family nobody could reach, hasn't answered, or wrote what nobody settled, and whoever was to
     * come later and isn't here yet.
     */
    waiting: z.int(),
  }),
  run: async ({ db, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const alarms = await db.query.absences.findMany({
      orderBy: (row) => [desc(row.day), asc(row.id)],
      where: { AND: [listWaiting(today)], state: "alarm" },
      with: { person: WITH_PLACES },
    });

    // A child missing since yesterday is one child.
    const byChild = [...new Map(alarms.toReversed().map((one) => [one.personId, one])).values()];

    const others = {
      AND: [listWaiting(today)],
      state: { ne: "alarm" },
    } satisfies Filter<"absences">;

    const [waiting, other] = await Promise.all([
      db.query.absences.findMany({
        columns: { id: true, story: true },
        orderBy: { id: "asc" },
        where: others,
      }),
      db.query.absences.findFirst({ where: others, with: { person: WITH_PLACES } }),
    ]);

    const only = byChild.length + waiting.length === 1 ? (byChild[0] ?? other) : undefined;

    return {
      alarms: byChild.map(({ day, id, person, story }) => ({
        absenceId: id,
        className: findPlaceOn(person, day)?.schoolClass.name ?? null,
        // Taken, it stops ringing for the time a call takes.
        isTaken: findCalls({ now, story: readStory(story) }).length > 0,
        name: getFullName(person),
        personId: person.id,
      })),
      only: only
        ? {
            className: findPlaceOn(only.person, only.day)?.schoolClass.name ?? null,
            name: getFullName(only.person),
          }
        : null,
      revision: toRevision({ cases: [...alarms, ...waiting], now }),
      waiting: waiting.length,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
