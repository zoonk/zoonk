import "server-only";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { getSchoolDay, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { seal } from "../access/seal";
import { toDate, toDay } from "../day/day-date";
import { heldOn } from "../day/their-subjects";
import { addSaid, holdTalks, openTalks, toTried } from "./hold-talk";
import { DAYS_TO_HELP } from "./see-to-talk";
import { TALKS } from "./talk-reasons";

const MAX_WORDS = 500;
const MAX_STEP = 120;
/** How long a talk taken off the list can be put back. */
const MINUTES_TO_UNDO = 10;

const aboutChild = z.strictObject({ personId: uuidSchema() });
const target = ({ personId }: { personId: string }) => ({ person: personId });
const saved = { saved: true as const };
const output = z.object({ saved: z.literal(true) });

async function mustBeStudent({
  db,
  now,
  personId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}): Promise<void> {
  const here = await db.enrollment.count({
    where: { AND: openOn({ now, schools: [school] }), kind: "main", personId },
  });

  if (here === 0) {
    refuse("notHere");
  }
}

/** Somebody the rules said nothing about, whom a person noticed. */
export const addToTalk = defineSchoolChange({
  area: "care",
  input: aboutChild.extend({ words: z.string().trim().max(MAX_WORDS) }),
  name: "addToTalk",
  output,
  run: async ({ actor, db, now, school }, { personId, words }) => {
    await mustBeStudent({ db, now, personId, school });
    const sealed = words ? seal(words) : null;

    await addSaid({
      db,
      now,
      personId,
      said: sealed ? { byId: actor.personId, is: "said", words: sealed } : null,
    });

    return { after: { words: sealed }, before: null, output: saved };
  },
  target,
});

/** Only somebody who has this student already hears about them, so a next step is never a way to more. */
async function hasStudent({
  db,
  now,
  ownerId,
  personId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  ownerId: string;
  personId: string;
  school: SchoolFacts;
}): Promise<boolean> {
  const changes = Object.fromEntries(
    Object.entries(school.settings.roles).map(([role, { access }]) => [role, access]),
  );

  const roles = await db.schoolRole.findMany({
    where: {
      AND: [
        heldOn(now),
        {
          OR: [
            { reach: "school" },
            { studentId: personId },
            { schoolClass: { enrollments: { some: { endsOn: null, personId } } } },
            {
              classSubject: { schoolClass: { enrollments: { some: { endsOn: null, personId } } } },
            },
          ],
        },
      ],
      personId: ownerId,
    },
  });

  return roles.some(({ role }) => getRoleAccess({ changes, role }).notes === "change");
}

/** What the team will do, and whose it is. */
export const planTalk = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({
    nextStep: z.string().trim().min(1).max(MAX_STEP),
    ownerId: uuidSchema(),
  }),
  name: "planTalk",
  output,
  run: async ({ db, now, school }, { nextStep, ownerId, personId }) => {
    await mustBeStudent({ db, now, personId, school });

    if (!(await hasStudent({ db, now, ownerId, personId, school }))) {
      return refuse("notTheirStudent");
    }

    const open = await openTalks({ db, now, personId, school });
    const [first] = open;

    if (!first) {
      return refuse("notListed");
    }

    await db.concern.updateMany({
      data: { lookAgainOn: null, nextStep, ownerId },
      where: { id: { in: open.map(({ id }) => id) } },
    });

    return {
      after: { nextStep: seal(nextStep), ownerId },
      before: {
        nextStep: first.nextStep === null ? null : seal(first.nextStep),
        ownerId: first.ownerId,
      },
      output: saved,
    };
  },
  target,
});

/** Done, by whoever had it or anyone of the team. It comes back in two weeks to say if it helped. */
export const tickTalk = defineSchoolChange({
  alsoChanges: ["care"],
  area: "notes",
  input: aboutChild.extend({ isDone: z.boolean() }),
  name: "tickTalk",
  output,
  run: async ({ actor, db, may, now, school }, { isDone, personId }) => {
    const open = await holdTalks(db, personId);
    const planned = open.filter(({ nextStep }) => nextStep !== null);

    const own = planned.filter(
      ({ ownerId }) => ownerId === actor.personId || may("change", "care"),
    );

    if (own.length === 0) {
      return refuse("notYours");
    }

    const today = toDay(getSchoolDay({ now, timeZone: school.timeZone }));

    await db.concern.updateMany({
      data: { lookAgainOn: isDone ? toDate(addIsoDays({ day: today, days: DAYS_TO_HELP })) : null },
      where: { id: { in: own.map(({ id }) => id) } },
    });

    return { after: { isDone }, before: { isDone: !isDone }, output: saved };
  },
  target,
});

/** Two weeks later. A yes ends it, and a no puts it back with nothing decided. */
export const sayItHelped = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({ helped: z.boolean() }),
  name: "sayItHelped",
  output,
  run: async ({ db, now }, { helped, personId }) => {
    const open = await holdTalks(db, personId);

    if (open.length === 0) {
      return refuse("notListed");
    }

    for (const talk of open) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db.concern.update({
        data: helped ? { closedAt: now, helped } : toTried(talk),
        where: { id: talk.id },
      });
    }

    return { after: { helped }, before: null, output: saved };
  },
  target,
});

/** There was nothing to do about it. The rules start counting again from here. */
export const endTalk = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({
    isOver: z.boolean().describe("False puts back what was just taken off"),
  }),
  name: "endTalk",
  output,
  run: async ({ db, now, school }, { isOver, personId }) => {
    if (isOver) {
      const open = await openTalks({ db, now, personId, school });

      await db.concern.updateMany({
        data: { closedAt: now },
        where: { id: { in: open.map(({ id }) => id) } },
      });

      return { after: { isOver }, before: { isOver: !isOver }, output: saved };
    }

    const open = await holdTalks(db, personId);
    const known = new Set(open.map(({ why }) => why));

    const just = await db.concern.findMany({
      where: {
        closedAt: { gte: new Date(now.getTime() - MINUTES_TO_UNDO * MS_PER_MINUTE) },
        helped: null,
        personId,
        // Who asked for somebody was closed by whoever talked with them, and this never opens it again.
        why: { in: TALKS },
      },
    });

    await db.concern.updateMany({
      data: { closedAt: null },
      where: { id: { in: just.filter(({ why }) => !known.has(why)).map(({ id }) => id) } },
    });

    return { after: { isOver }, before: { isOver: !isOver }, output: saved };
  },
  target,
});
