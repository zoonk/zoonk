import "server-only";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { getSchoolDay, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { seal } from "../access/seal";
import { liveRole } from "../roles/role-rules";
import { toJson } from "../work/to-json";
import { FOR_DAY, addSaid, holdTalks, isForDay, openTalks, putBack, withoutDay } from "./hold-talk";
import { DAYS_TO_HELP } from "./see-to-talk";
import { TALK, TALKS } from "./talk-reasons";

const MAX_WORDS = 500;
const MAX_STEP = 120;
/** How long a talk taken off the list can be put back. */
const MINUTES_TO_UNDO = 10;

const aboutChild = z.strictObject({ personId: uuidSchema() });
/** The step on the screen, as it was agreed. Null for what nobody decided anything about. */
const step = z.string().nullable();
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
  const here = await db.$count(
    tables.enrollments,
    matching.enrollments({ AND: [openOn({ now, schools: [school] })], kind: "main", personId }),
  );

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

/** A promise to one student, kept by whoever made it: what to do and the day it's for, which is when it shows up. */
export const comeBackTo = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({ day: z.iso.date(), nextStep: z.string().trim().min(1).max(MAX_STEP) }),
  name: "comeBackTo",
  output,
  run: async ({ actor, db, now, school }, { day, nextStep, personId }) => {
    await mustBeStudent({ db, now, personId, school });

    if (parseIsoDay(day) < getSchoolDay({ now, timeZone: school.timeZone })) {
      return refuse("pastDay");
    }

    const open = await holdTalks(db, personId);

    const same = open.find(
      (one) => one.nextStep === nextStep && one.ownerId === actor.personId && isForDay(one),
    );

    if (same) {
      await db
        .update(tables.concerns)
        .set({ lookAgainOn: parseIsoDay(day) })
        .where(eq(tables.concerns.id, same.id));
    } else {
      await db
        .insert(tables.concerns)
        .values({
          createdAt: now,
          lookAgainOn: parseIsoDay(day),
          nextStep,
          ownerId: actor.personId,
          personId,
          seen: toJson([FOR_DAY]),
          why: TALK,
        });
    }

    return { after: { day, nextStep: seal(nextStep) }, before: null, output: saved };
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
  const enrollments = { AND: [openOn({ now, schools: [school] })], personId };

  const roles = await db.query.schoolRoles.findMany({
    where: {
      AND: [
        liveRole(now),
        {
          OR: [
            { reach: "school" },
            { studentId: personId },
            { schoolClass: { enrollments } },
            { classSubject: { schoolClass: { enrollments } } },
          ],
        },
      ],
      personId: ownerId,
    },
  });

  return roles.some(
    ({ role }) => getRoleAccess({ role, roles: school.settings.roles }).notes === "change",
  );
}

/** What the team will do, and whose it is: a first step, or another in place of the one on the screen. */
export const planTalk = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({
    nextStep: z.string().trim().min(1).max(MAX_STEP),
    ownerId: uuidSchema(),
    replaces: step,
  }),
  name: "planTalk",
  output,
  run: async ({ db, now, school }, { nextStep, ownerId, personId, replaces }) => {
    await mustBeStudent({ db, now, personId, school });

    if (!(await hasStudent({ db, now, ownerId, personId, school }))) {
      return refuse("notTheirStudent");
    }

    const all = await openTalks({ db, now, personId, school });
    const open = all.filter((one) => one.nextStep === replaces);
    const [first] = open;

    if (!first) {
      return refuse("stepChanged");
    }

    await db
      .update(tables.concerns)
      .set({ lookAgainOn: null, nextStep, ownerId })
      .where(matching.concerns({ id: { in: open.map(({ id }) => id) } }));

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
  input: aboutChild.extend({ isDone: z.boolean(), nextStep: z.string() }),
  name: "tickTalk",
  output,
  run: async ({ actor, db, may, now, school }, { isDone, nextStep, personId }) => {
    const open = await holdTalks(db, personId);

    const own = open.filter(
      (one) => one.nextStep !== null && (one.ownerId === actor.personId || may("change", "care")),
    );

    if (own.length === 0) {
      return refuse("notYours");
    }

    const pressed = own.filter(
      (one) => one.nextStep === nextStep && (one.lookAgainOn === null || isForDay(one)) === isDone,
    );

    if (pressed.length === 0) {
      return refuse("stepChanged");
    }

    const today = toIsoDay(getSchoolDay({ now, timeZone: school.timeZone }));

    const lookAgainOn = isDone ? parseIsoDay(addIsoDays({ day: today, days: DAYS_TO_HELP })) : null;

    for (const one of pressed) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db
        .update(tables.concerns)
        .set({ lookAgainOn, seen: withoutDay(one) })
        .where(eq(tables.concerns.id, one.id));
    }

    return { after: { isDone }, before: { isDone: !isDone }, output: saved };
  },
  target,
});

/** Two weeks later. A yes ends it, and a no puts it back with nothing decided. */
export const sayItHelped = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({
    helped: z.boolean(),
    /** The day it was to be looked at again, since the same step may have been tried twice. */
    lookAgainOn: z.iso.date(),
    nextStep: z.string(),
  }),
  name: "sayItHelped",
  output,
  run: async ({ db, now }, { helped, lookAgainOn, nextStep, personId }) => {
    const open = await holdTalks(db, personId);

    const asked = open.filter(
      (one) =>
        one.nextStep === nextStep && one.lookAgainOn && toIsoDay(one.lookAgainOn) === lookAgainOn,
    );

    if (asked.length === 0) {
      return refuse("stepChanged");
    }

    for (const talk of asked) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await (helped
        ? db
            .update(tables.concerns)
            .set({ closedAt: now, helped })
            .where(eq(tables.concerns.id, talk.id))
            .returning()
            .then(foundRow)
        : putBack(db, talk));
    }

    return { after: { helped }, before: null, output: saved };
  },
  target,
});

/** There was nothing to do about it. The rules start counting again from here. */
export const endTalk = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({ nextStep: step }),
  name: "endTalk",
  output: z.object({
    /** What was taken off, to put back the very same. */
    endedIds: z.array(z.string()),
  }),
  run: async ({ db, now, school }, { nextStep, personId }) => {
    const open = await openTalks({ db, now, personId, school });
    const endedIds = open.filter((one) => one.nextStep === nextStep).map(({ id }) => id);

    if (endedIds.length === 0) {
      return refuse("stepChanged");
    }

    await db
      .update(tables.concerns)
      .set({ closedAt: now })
      .where(matching.concerns({ id: { in: [...endedIds] } }));

    return { after: { isOver: true }, before: { isOver: false }, output: { endedIds } };
  },
  target,
});

/** Puts back what was just taken off, with the step it had. */
export const bringTalkBack = defineSchoolChange({
  alsoChanges: ["notes"],
  area: "care",
  input: aboutChild.extend({ endedIds: z.array(uuidSchema()).min(1) }),
  name: "bringTalkBack",
  output,
  run: async ({ db, now }, { endedIds, personId }) => {
    await holdTalks(db, personId);

    const ended = await db.query.concerns.findMany({
      where: {
        // What helped was ended by its answer, and has nothing to undo.
        OR: [{ helped: { isNull: true } }, { helped: false }],
        closedAt: { gte: new Date(now.getTime() - MINUTES_TO_UNDO * MS_PER_MINUTE) },
        id: { in: [...endedIds] },
        personId,
        // Who asked for somebody was closed by whoever talked with them, and this never opens it again.
        why: { in: [...TALKS] },
      },
    });

    if (ended.length === 0) {
      return refuse("stepChanged");
    }

    for (const talk of ended) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await (talk.nextStep
        ? db
            .update(tables.concerns)
            .set({ closedAt: null })
            .where(eq(tables.concerns.id, talk.id))
            .returning()
            .then(foundRow)
        : putBack(db, talk));
    }

    return { after: { isOver: false }, before: { isOver: true }, output: saved };
  },
  target,
});
