import "server-only";
import { type Absence } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { readSeenDays } from "../attendance/read-seen";
import { listWholePerson } from "../people/person-ids";
import { readStory } from "./absence-story";

/**
 * The days from today on that somebody said a child won't come, one for each time it was said. `canTakeBack` is
 * false once a class counted them as away today and no other day is left.
 */
export const saidAwaySchema = z.array(
  z.object({
    canTakeBack: z.boolean(),
    /** They come that day, and not for its start. */
    comesLater: z.boolean(),
    endsOn: z.iso.date(),
    startsOn: z.iso.date(),
  }),
);
export type SaidAwayDays = z.output<typeof saidAwaySchema>;

/** What was said, in the spans it was said in. */
export function readSaidAway({
  days,
  isCounted,
  today,
}: {
  days: readonly Pick<Absence, "day" | "story">[];
  /** A class has already said they're away today. */
  isCounted: boolean;
  today: string;
}): SaidAwayDays {
  const said = days.map(({ day, story }) => ({
    day: toIsoDay(day),
    last: readStory(story).findLast(({ step }) => step === "announced"),
  }));

  const spans = Map.groupBy(said, ({ last }) => last?.at.getTime());

  return [...spans.values()].map((span) => {
    const inOrder = span.map(({ day }) => day).toSorted();
    const [startsOn = today, endsOn = startsOn] = [inOrder.at(0), inOrder.at(-1)];

    return {
      canTakeBack: !isCounted || endsOn > today,
      comesLater: span[0]?.last?.choice === "later",
      endsOn,
      startsOn,
    };
  });
}

/** The same of one student, for whoever at the school may say it for a family that phoned. */
export const seeSaidAway = defineSchoolRead({
  area: "attendance",
  forChangers: true,
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeSaidAway",
  output: z.object({
    days: saidAwaySchema,
    /** The attendance that has them here today, which has to be put right before anybody says they aren't. */
    here: z.object({ classId: z.string(), className: z.string(), slot: z.int() }).nullable(),
    today: z.iso.date(),
  }),
  run: async ({ db, now, school: { timeZone } }, { personId: askedId }) => {
    const today = getSchoolDay({ now, timeZone });
    const [personId = askedId] = await listWholePerson(db, askedId);

    const days = await db.query.absences.findMany({
      columns: { day: true, story: true },
      orderBy: { day: "asc" },
      where: { day: { gte: today }, personId, state: "announced" },
    });

    const seenDays = await readSeenDays({ day: today, db, personIds: [personId], timeZone });
    const seen = seenDays.get(personId);
    const roll = seen?.isHere ? seen.roll : null;

    const inClass =
      roll &&
      (await db.query.schoolClasses.findFirst({
        columns: { id: true, name: true },
        where: { id: roll.classId },
      }));

    return {
      days: readSaidAway({ days, isCounted: Boolean(seen?.isAway), today: toIsoDay(today) }),
      here:
        roll && inClass ? { classId: inClass.id, className: inClass.name, slot: roll.slot } : null,
      today: toIsoDay(today),
    };
  },
  target: ({ personId }) => ({ personOfSchool: personId }),
});
