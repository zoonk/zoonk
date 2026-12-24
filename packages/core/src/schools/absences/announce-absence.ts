import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { seal } from "../access/seal";
import { toDate, toDay } from "../day/day-date";

const MAX_WORDS = 1000;
/** The longest a family can say ahead by itself. A longer one is a talk with the school. */
const MOST_DAYS = 14;

/** A family says ahead that their child won't come, so the class already knows and nobody asks them. */
export const announceAbsence = defineSchoolChange({
  area: "attendance",
  audiences: ["family"],
  input: z.strictObject({
    endsOn: z.iso.date(),
    personId: uuidSchema(),
    reason: z.enum(["other", "sick"]),
    startsOn: z.iso.date(),
    words: z.string().trim().max(MAX_WORDS),
  }),
  name: "announceAbsence",
  output: z.object({ absenceId: z.string() }),
  run: async ({ db, now, school }, { endsOn, personId, reason, startsOn, words }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });
    const [from, to] = [toDate(startsOn), toDate(endsOn)];
    const days = (to.getTime() - from.getTime()) / MS_PER_DAY;

    if (from < today || days < 0 || days >= MOST_DAYS) {
      return refuse("wrongDays");
    }

    // Asked about already: what they say now answers that.
    const known = await db.absence.findUnique({
      where: { personStart: { personId, startsOn: from } },
    });

    if (known && known.state !== "announced") {
      return refuse("alreadyAsked");
    }

    const data = {
      endsOn: to,
      reason,
      state: "announced" as const,
      words: words ? seal(words) : null,
    };

    await db.absence.createMany({
      data: { ...data, personId, startsOn: from },
      skipDuplicates: true,
    });

    const { id } = await db.absence.update({
      data,
      where: { personStart: { personId, startsOn: from } },
    });

    return {
      after: { endsOn, reason, startsOn, words: data.words },
      before: known && { endsOn: toDay(known.endsOn), reason: known.reason, startsOn },
      output: { absenceId: id },
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
