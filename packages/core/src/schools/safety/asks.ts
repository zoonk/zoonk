import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type Concern } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolFacts } from "../access/school-facts";
import { getFullName, getInitials } from "../day/shown-name";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { findPlace } from "../places/find-place";
import { openWords } from "../work/own-words";
import { toJson } from "../work/to-json";
import { type Helper, listHelpers } from "./helpers";
import { type ToldStep, listWhoKnows, readTold } from "./plan-telling";
import { startTellingHelpers } from "./tell-helpers";

/** `Concern.why` of what reaches the people the school named, and nobody else. */
export const ASKED = "askedForPerson";
export const WROTE = "wroteSomething";

const inSchool = z.strictObject({ schoolId: uuidSchema() });
const aboutPerson = z.strictObject({ personId: uuidSchema() });

/** `Concern.seen` of something a student wrote: the answers a model thought someone should read. */
const seenAnswersSchema = z.array(z.object({ answerId: z.string() }));

function openAsks(db: SchoolsDb, personId?: string) {
  return db.concern.findMany({
    orderBy: { createdAt: "asc" },
    where: { closedAt: null, personId, why: { in: [ASKED, WROTE] } },
  });
}

function whoKnows({
  concern,
  helpers,
  now,
  settings,
}: {
  concern: Pick<Concern, "createdAt" | "told">;
  helpers: readonly Helper[];
  now: Date;
  settings: SchoolFacts["settings"];
}): Helper[] {
  const known = new Set(
    listWhoKnows({
      askedAt: concern.createdAt,
      helperIds: helpers.map(({ personId }) => personId),
      minutes: settings.helperMinutes,
      now,
      told: readTold(concern.told),
    }),
  );

  return helpers.filter(({ personId }) => known.has(personId));
}

function findGoing(told: readonly ToldStep[]): string | null {
  return told.findLast(({ step }) => step === "goes")?.personId ?? null;
}

const talkSchema = z.object({
  /** Their own ask, while nobody has written that they talked. */
  asked: z
    .object({
      /** Who said they're on their way. */
      coming: z.string().nullable(),
      /** Who knows by now, the first one first. */
      known: z.array(z.string()),
    })
    .nullable(),
  /** Whom the button tells. Null when the school's people all left. */
  helper: z
    .object({
      initials: z.string(),
      name: z.string(),
      place: z.string().nullable(),
      shortName: z.string(),
    })
    .nullable(),
  /** The country's own free lines. */
  lines: z.array(z.object({ allDay: z.boolean(), name: z.string(), phone: z.string() })),
});

/** What the page a student opens says. Never cached: it's about right now. */
export const seeTalk = defineSchoolRead({
  area: "people",
  audiences: ["student"],
  input: aboutPerson,
  name: "seeTalk",
  output: talkSchema,
  run: async ({ db, now, school }, { personId: own }) => {
    const helpers = await listHelpers({ db, now, school });

    const concern = await db.concern.findFirst({
      where: { closedAt: null, personId: own, why: ASKED },
    });

    const { settings } = school;
    const going = concern && findGoing(readTold(concern.told));

    return {
      asked: concern && {
        coming: helpers.find(({ personId }) => personId === going)?.shortName ?? null,
        known: whoKnows({ concern, helpers, now, settings }).map(({ shortName }) => shortName),
      },
      helper: helpers[0] ?? null,
      lines: findPlace({ code: school.place }).help ?? [],
    };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** Opens it once however often they press, with the telling it owes. Null when it was already open. */
async function openAsk({
  answerId,
  db,
  now,
  personId,
}: {
  /** What they wrote, when nobody pressed anything. */
  answerId?: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
}): Promise<string | null> {
  const id = randomUUIDv7();
  const why = answerId ? WROTE : ASKED;
  const seen = answerId ? [{ answerId }] : [];

  const { count } = await db.concern.createMany({
    data: { createdAt: now, id, personId, seen: toJson(seen), told: [], why },
    skipDuplicates: true,
  });

  if (count === 0) {
    await db.$executeRaw`
      UPDATE concerns SET seen = seen || ${JSON.stringify(seen)}::jsonb, updated_at = now()
      WHERE person_id = ${personId}::uuid AND why = ${why} AND closed_at IS NULL`;

    return null;
  }

  await oweSchoolWork(db, { dueAt: now, kind: "tellHelpers", rowId: id });
  return id;
}

/**
 * A student asks for a person, with one tap and no reason. It's their own row, so nothing goes in the
 * history, which more people read than the ones the school named.
 */
export const askForPerson = defineSchoolChange({
  area: "asks",
  audiences: ["student"],
  input: aboutPerson,
  isOwnWork: true,
  name: "askForPerson",
  output: z.object({ asked: z.literal(true) }),
  run: async ({ db, now, school }, { personId }) => {
    const helpers = await listHelpers({ db, now, school });

    if (helpers.length === 0) {
      return refuse("nobodyThere");
    }

    await openAsk({ db, now, personId });
    return { after: {}, before: null, output: { asked: true as const } };
  },
  target: ({ personId }) => ({ person: personId }),
});

/** Something a student wrote that a person should read. Called by our own gate, never by a screen. */
export async function reportWords(input: {
  answerId: string;
  db: SchoolsDb;
  now: Date;
  personId: string;
}): Promise<void> {
  await openAsk(input);
}

/** Asks, and starts telling at once. */
export async function askForPersonNow({ personId }: { personId: string }) {
  const answer = await changeSchool(askForPerson, { personId });

  if (answer.status === "ready") {
    startTellingHelpers();
  }

  return answer;
}

/** How many students wait for this person, for a card that names nobody. */
export const countAsks = defineSchoolRead({
  area: "asks",
  input: inSchool,
  name: "countAsks",
  namesNobody: true,
  output: z.object({ waiting: z.int() }),
  run: async ({ actor, db, now, school }) => {
    const helpers = await listHelpers({ db, now, school });
    const { settings } = school;

    const open = await openAsks(db);

    const waiting = open.filter((concern) =>
      whoKnows({ concern, helpers, now, settings }).some(
        ({ personId }) => personId === actor.personId,
      ),
    );

    return { waiting: waiting.length };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const askSchema = z.object({
  askedAt: z.iso.datetime(),
  className: z.string().nullable(),
  /** Whoever said they're going. */
  going: z.object({ isMe: z.boolean(), name: z.string() }).nullable(),
  id: z.string(),
  initials: z.string(),
  name: z.string(),
  personId: z.string(),
  why: z.enum([ASKED, WROTE]),
  /** What they wrote, when that's why. */
  words: z.array(z.string()),
});

export type SeenAsk = z.output<typeof askSchema>;

async function readWrittenWords(db: SchoolsDb, seen: unknown): Promise<string[]> {
  const ids = seenAnswersSchema.parse(seen).map(({ answerId }) => answerId);

  const answers =
    ids.length === 0 ? [] : await db.workAnswer.findMany({ where: { id: { in: ids } } });

  return answers.flatMap(({ words }) => (words ? openWords(words).filter(Boolean) : []));
}

/** Who asked. Opened with a press, and each opening is written down for the people the school named. */
export const seeAsks = defineSchoolRead({
  area: "asks",
  input: inSchool,
  name: "seeAsks",
  output: z.object({ asks: z.array(askSchema), timeZone: z.string() }),
  run: async ({ actor, db, now, school }) => {
    const helpers = await listHelpers({ db, now, school });
    const concerns = await openAsks(db);

    const people = await db.schoolPerson.findMany({
      include: {
        enrollments: {
          include: { schoolClass: { select: { name: true } } },
          where: { endsOn: null, kind: "main" },
        },
      },
      where: { id: { in: concerns.map(({ personId }) => personId) } },
    });

    const asks: SeenAsk[] = [];

    for (const { createdAt, id, personId, seen, told, why } of concerns) {
      const person = people.find((one) => one.id === personId);
      const going = findGoing(readTold(told));

      if (person) {
        asks.push({
          askedAt: createdAt.toISOString(),
          className: person.enrollments[0]?.schoolClass.name ?? null,
          going: going
            ? {
                isMe: going === actor.personId,
                name: helpers.find((one) => one.personId === going)?.shortName ?? "",
              }
            : null,
          id,
          initials: getInitials(person),
          name: getFullName(person),
          personId,
          why: why === WROTE ? WROTE : ASKED,
          // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          words: why === WROTE ? await readWrittenWords(db, seen) : [],
        });
      }
    }

    return { asks, timeZone: school.timeZone };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

async function holdAsks(db: SchoolsDb, personId: string) {
  await db.$queryRaw`
    SELECT id FROM concerns WHERE person_id = ${personId}::uuid AND closed_at IS NULL FOR UPDATE`;

  return openAsks(db, personId);
}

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

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await db.concern.update({
        data: { ownerId: actor.personId, told: toJson([...readTold(told), step]) },
        where: { id },
      });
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

    const sent = await db.concern.findMany({
      where: { id: { in: askIds }, personId, why: { in: [ASKED, WROTE] } },
    });

    // One that's already as asked stays. A closed one doesn't open beside another they made since.
    const changed = sent.filter(({ closedAt, why }) =>
      talked ? closedAt === null : closedAt !== null && !isOpen.has(why),
    );

    await db.concern.updateMany({
      data: talked ? { closedAt: now, ownerId: actor.personId } : { closedAt: null },
      where: { id: { in: changed.map(({ id }) => id) } },
    });

    for (const { id: rowId } of changed) {
      const work = { kind: "tellHelpers" as const, rowId };

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await (talked ? finishSchoolWork(db, work) : oweSchoolWork(db, { ...work, dueAt: now }));
    }

    return { after: { talked }, before: null, output: { talked } };
  },
  target: ({ personId }) => ({ person: personId }),
});
