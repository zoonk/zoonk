import "server-only";
import { type Filter, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { getFullName } from "../day/shown-name";
import { readStory } from "./absence-story";
import { WITH_PLACES, findPlaceOn } from "./find-place-on";
import { NEXT_PERSON_MS } from "./plan-alarm";
import { listWaiting } from "./waiting-absences";

/**
 * Whether a child is missing right now, for the frame of whoever answers for the school. It rings on every open
 * page of theirs, so it's asked often and answers little.
 */
export const seeAlarms = defineSchoolRead({
  area: "attendance",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeAlarms",
  output: z.object({
    alarms: z.array(
      z.object({
        absenceId: z.string(),
        className: z.string().nullable(),
        isTaken: z.boolean(),
        name: z.string(),
      }),
    ),
    /** Whom it's about, when only one waits: whoever answers reads who before they open anything. */
    only: z.object({ className: z.string().nullable(), name: z.string() }).nullable(),
    /**
     * Children whose family nobody could reach, hasn't answered, or wrote what nobody settled, and whoever was to
     * come later and isn't here yet.
     */
    waiting: z.int(),
  }),
  run: async ({ db, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const alarms = await db.query.absences.findMany({
      orderBy: { day: "desc" },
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
      db.$count(tables.absences, matching.absences(others)),
      db.query.absences.findFirst({ where: others, with: { person: WITH_PLACES } }),
    ]);

    const only = byChild.length + waiting === 1 ? (byChild[0] ?? other) : undefined;

    return {
      alarms: byChild.map(({ day, id, person, story }) => {
        const calling = readStory(story).findLast(({ step }) => step === "calling");

        return {
          absenceId: id,
          className: findPlaceOn(person, day)?.schoolClass.name ?? null,
          // Taken, it stops ringing for the time a call takes.
          isTaken:
            calling !== undefined && now.getTime() - calling.at.getTime() < 3 * NEXT_PERSON_MS,
          name: getFullName(person),
        };
      }),
      only: only
        ? {
            className: findPlaceOn(only.person, only.day)?.schoolClass.name ?? null,
            name: getFullName(only.person),
          }
        : null,
      waiting,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
