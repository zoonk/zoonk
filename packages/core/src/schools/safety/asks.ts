import "server-only";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { startTellingHelpers } from "../due/start-due-work";
import { readPlaceNow } from "../people/place-now";
import { buildCalendar } from "../places/calendar";
import { findPlace } from "../places/find-place";
import { yearRulesSchema } from "../places/year-schema";
import { toJson } from "../work/to-json";
import { isAnybodyThere } from "./anybody-there";
import { ASKED, WHY } from "./ask-reasons";
import { listHelpers } from "./helpers";
import { holdAsks, openAsk, whoKnows } from "./open-asks";
import { findGoing, readTold } from "./plan-telling";

const aboutPerson = z.strictObject({ personId: uuidSchema() });

const talkSchema = z.object({
  /** Their own ask, while nobody has written that they talked. */
  asked: z
    .object({
      /** Who said they're on their way. */
      coming: z.string().nullable(),
      comingId: z.string().nullable(),
      /** Who knows by now, the first one first. */
      known: z.array(z.string()),
      knownIds: z.array(z.string()),
    })
    .nullable(),
  /** Whom the button tells when nobody was picked. Null when the school's people all left. */
  helper: z
    .object({
      initials: z.string(),
      name: z.string(),
      place: z.string().nullable(),
      shortName: z.string(),
    })
    .nullable(),
  /** Everyone a student may pick, in the school's order. */
  helpers: z.array(
    z.object({
      initials: z.string(),
      name: z.string(),
      personId: z.string(),
      place: z.string().nullable(),
      shortName: z.string(),
    }),
  ),
  /** False on a day without classes and while the school is quiet, when nobody could come. */
  isAnybodyThere: z.boolean(),
  /** The country's own free lines. */
  lines: z.array(z.object({ allDay: z.boolean(), name: z.string(), phone: z.string() })),
});

/** What the page a student opens says. Never cached: it's about right now. */
export const seeTalk = defineSchoolRead({
  area: "people",
  audiences: ["student"],
  input: aboutPerson,
  isOnPhone: true,
  name: "seeTalk",
  output: talkSchema,
  run: async ({ db, now, school }, { personId: own }) => {
    const helpers = await listHelpers({ db, now, school });

    const concern = await db.query.concerns.findFirst({
      where: { closedAt: { isNull: true }, personId: own, why: ASKED },
    });

    const { settings } = school;
    const helperIds = helpers.map(({ personId }) => personId);
    const going = concern && findGoing({ helperIds, told: readTold(concern.told) });
    const coming = helpers.find(({ personId }) => personId === going);
    const known = concern ? whoKnows({ concern, helpers, now, settings }) : [];
    const place = await readPlaceNow(db, { now, personId: own, school });

    return {
      asked: concern
        ? {
            coming: coming?.shortName ?? null,
            comingId: coming?.personId ?? null,
            known: known.map(({ shortName }) => shortName),
            knownIds: known.map(({ personId }) => personId),
          }
        : null,
      helper: helpers[0] ?? null,
      helpers,
      isAnybodyThere:
        place !== null &&
        isAnybodyThere({
          calendar: buildCalendar({
            grade: place.gradeKey,
            rules: yearRulesSchema.parse(place.schoolClass.year.rules),
          }),
          now,
          quiet: settings.quietHours,
          timeZone: school.timeZone,
        }),
      lines: findPlace({ code: school.place }).help ?? [],
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/**
 * A student asks for a person, with one tap and no reason. It's their own row, so nothing goes in the
 * history, which more people read than the ones the school named.
 */
export const askForPerson = defineSchoolChange({
  area: "asks",
  audiences: ["student"],
  input: aboutPerson.extend({
    /** Whom they picked. Without one, or once that one left, it's the first the school named. */
    helperId: uuidSchema().nullable().optional(),
  }),
  isOnPhone: true,
  isOwnWork: true,
  name: "askForPerson",
  output: z.object({ asked: z.literal(true) }),
  run: async ({ db, now, school }, { helperId, personId }) => {
    const helpers = await listHelpers({ db, now, school });

    if (helpers.length === 0) {
      return refuse("nobodyThere");
    }

    const asked = helpers.find((helper) => helper.personId === helperId);

    await openAsk({ askedId: asked?.personId, db, now, personId, why: ASKED });
    return { after: {}, before: null, output: { asked: true as const } };
  },
  starts: () => startTellingHelpers(),
  target: ({ personId }) => ({ person: personId }),
});

/** "I'm going": the others stop being told, and the student sees who's coming. */
export const goToStudent = defineSchoolChange({
  area: "asks",
  input: aboutPerson,
  name: "goToStudent",
  output: z.object({ going: z.boolean() }),
  run: async ({ actor, db, now }, { personId }) => {
    const concerns = await holdAsks(db, personId);

    for (const { id, told } of concerns) {
      const step = { at: now, personId: actor.personId, step: "goes" as const };

      foundRow(
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await db
          .update(tables.concerns)
          .set({ ownerId: actor.personId, told: toJson([...readTold(told), step]) })
          .where(eq(tables.concerns.id, id))
          .returning({ id: tables.concerns.id }),
      );
    }

    const going = concerns.length > 0;
    return { after: { going }, before: null, output: { going } };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** "We talked" ends it. Saying it by mistake is undone with `talked: false`. */
export const sayWeTalked = defineSchoolChange({
  area: "asks",
  input: aboutPerson.extend({ askIds: z.array(uuidSchema()).min(1), talked: z.boolean() }),
  name: "sayWeTalked",
  output: z.object({ talked: z.boolean() }),
  run: async ({ actor, db, now }, { askIds, personId, talked }) => {
    const held = await holdAsks(db, personId);
    const isOpen = new Set(held.map(({ why }) => why));

    const sent = await db.query.concerns.findMany({
      where: { id: { in: [...askIds] }, personId, why: { in: [...WHY] } },
    });

    // One that's already as asked stays. A closed one doesn't open beside another they made since.
    const changed = sent.filter(({ closedAt, why }) =>
      talked ? closedAt === null : closedAt !== null && !isOpen.has(why),
    );

    await db
      .update(tables.concerns)
      .set(talked ? { closedAt: now, ownerId: actor.personId } : { closedAt: null })
      .where(matching.concerns({ id: { in: changed.map(({ id }) => id) } }));

    for (const { id: rowId } of changed) {
      const work = { kind: "tellHelpers" as const, rowId };

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await (talked ? finishSchoolWork(db, work) : oweSchoolWork(db, { ...work, dueAt: now }));
    }

    return { after: { talked }, before: null, output: { talked } };
  },
  target: ({ personId }) => ({ person: personId }),
});
