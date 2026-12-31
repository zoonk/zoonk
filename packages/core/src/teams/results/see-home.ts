import { type TeamsTraining, asc, desc, foundRow, tables } from "@zoonk/db";
import "server-only";
import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { findLawCard } from "../../requirements/requirements";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { findWordsGaps, wordsGapSchema } from "../languages/words-gap";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { personLookSchema } from "../people/person-look-contract";
import { readWaitingProposals } from "../proposals/see-proposals";
import { listLate, listMissingNeeds } from "../required/company-part";
import { listBlankCourses } from "../trainings/list-blank-courses";
import { notExcusedOn } from "../work/_utils/not-excused";
import { findTaughtInPerson } from "../work/find-taught-in-person";
import { countLearners } from "./_utils/count-learners";
import { readSignatures } from "./_utils/read-signatures";
import { findWhoseDay } from "./_utils/whose-day";
import { countStates } from "./_utils/work-state";

const WEEKS = 8;
const STARTS_WITHIN_DAYS = 7;
const DUE_WITHIN_DAYS = 21;
const MOST_ROWS = 6;
const MOST_PROPOSALS = 100;

const personSchema = z.object({ id: uuidSchema(), look: personLookSchema, name: z.string() });

const decisionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("join"), names: z.array(z.string()) }),
  z.object({
    count: z.int(),
    kind: z.literal("proposals"),
    one: z
      .object({
        id: uuidSchema(),
        kind: z.enum(["course", "give", "lessons", "path", "reminder", "situation"]),
        title: z.string().nullable(),
      })
      .nullable(),
    via: z.string().nullable(),
  }),
  z.object({ id: uuidSchema(), kind: z.literal("draft"), title: z.string() }),
  z.object({ id: uuidSchema(), kind: z.literal("yourPart"), left: z.int(), title: z.string() }),
  z.object({
    id: uuidSchema(),
    keeper: z.string().nullable(),
    kind: z.literal("stillRight"),
    title: z.string(),
  }),
  z.object({
    dueOn: z.date(),
    id: uuidSchema(),
    /** Somebody has to teach it, so it opens the class to record. */
    isInPerson: z.boolean(),
    kind: z.literal("due"),
    title: z.string(),
    toGo: z.int(),
  }),
  /** Whoever took it and has only a name to sign, on a screen or on the sheet somebody prints. */
  z.object({
    count: z.int(),
    kind: z.literal("signatures"),
    trainings: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  }),
  z.object({
    id: uuidSchema(),
    kind: z.literal("note"),
    title: z.string().nullable(),
    words: z.string(),
  }),
  /** Whoever takes a course and reads a language that what the company wrote about it isn't in. */
  z.object({
    gap: wordsGapSchema,
    id: uuidSchema(),
    kind: z.literal("otherLanguage"),
    title: z.string(),
  }),
]);

export type Decision = z.output<typeof decisionSchema>;

/** One that only they still have waits for nobody else: it's with what was given to them. */
async function readDue(
  { db, personId: mine }: { db: PeopleDb; personId: string },
  today: Date,
): Promise<Decision[]> {
  const works = await db.query.teamsWorks.findMany({
    columns: { doneOn: true, dueOn: true, personId: true, startedOn: true },
    // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
    orderBy: { dueOn: "asc", training: { title: "asc" }, id: "asc" },
    where: {
      doneOn: { isNull: true },
      dueOn: { lt: new Date(today.getTime() + DUE_WITHIN_DAYS * MS_PER_DAY) },
      person: { leftOn: { isNull: true }, ...hereOn(today) },
      training: { cardId: { isNotNull: true } },
      ...notExcusedOn(today),
    },
    with: { training: { columns: { id: true, title: true } } },
  });

  const inPerson = await findTaughtInPerson(db, {
    trainingIds: works.flatMap(({ training }) => training?.id ?? []),
  });

  return [...Map.groupBy(works, ({ training }) => training?.id ?? "").values()].flatMap((them) => {
    const [first] = them;
    const hasOthers = them.some(({ personId }) => personId !== mine);
    const { dueOn, people } = findWhoseDay(them, today);

    return hasOthers && first?.training && first.dueOn
      ? [
          {
            dueOn: dueOn ?? first.dueOn,
            id: first.training.id,
            isInPerson: inPerson.has(first.training.id),
            kind: "due" as const,
            title: first.training.title,
            toGo: countStates(people).people,
          },
        ]
      : [];
  });
}

function toProposalRow(waiting: Awaited<ReturnType<typeof readWaitingProposals>>): Decision[] {
  const [first] = waiting;
  const tools = new Set(waiting.map(({ via }) => via));

  return first
    ? [
        {
          count: waiting.length,
          kind: "proposals",
          one: waiting.length === 1 ? { id: first.id, kind: first.kind, title: first.title } : null,
          via: tools.size === 1 ? first.via : null,
        },
      ]
    : [];
}

type HomeTraining = Pick<TeamsTraining, "askKeeperOn" | "cardId" | "id" | "state" | "title"> &
  Parameters<typeof listLate>[1] & {
    editions: readonly { courseId: string }[];
    keeper: { name: string } | null;
  };

function toCourseRow(
  training: HomeTraining,
  { blank, today }: { blank: ReadonlySet<string>; today: Date },
): Decision[] {
  const { askKeeperOn, cardId, editions, id, keeper, state, title } = training;
  const card = cardId && editions.length === 0 ? findLawCard(cardId) : null;

  if (state === "draft") {
    const isBlank = editions.some(({ courseId }) => blank.has(courseId));

    const left = card ? listMissingNeeds(card, training).length : 0;

    const row = card
      ? { id, kind: "yourPart" as const, left, title }
      : { id, kind: "draft" as const, title };

    return isBlank ? [] : [row];
  }

  const late = card ? listLate(card, training).length : 0;

  if (late > 0) {
    return [{ id, kind: "yourPart", left: late, title }];
  }

  return askKeeperOn && askKeeperOn <= today
    ? [{ id, keeper: keeper?.name ?? null, kind: "stillRight", title }]
    : [];
}

async function readOtherLanguages(db: PeopleDb, now: Date): Promise<Decision[]> {
  const { languages } = foundRow(await db.query.teamsCompanies.findFirst());
  const gaps = await findWordsGaps(db, { main: languages[0] ?? DEFAULT_LOCALE, now });

  const trainings = await db.query.teamsTrainings.findMany({
    columns: { id: true, title: true },
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: { id: { in: [...gaps.keys()] } },
  });

  return trainings.flatMap(({ id, title }) => {
    const gap = gaps.get(id);
    const readers = gap?.readers.filter(({ state }) => state === "missing") ?? [];

    return gap && readers.length > 0
      ? [{ gap: { ...gap, readers }, id, kind: "otherLanguage" as const, title }]
      : [];
  });
}

async function readDecisions(
  {
    db,
    now,
    organizationId,
    personId,
  }: { db: PeopleDb; now: Date; organizationId: string; personId: string },
  today: Date,
): Promise<Decision[]> {
  const [waiting, proposals, trainings, notes, due, signatures, otherLanguages] = await Promise.all(
    [
      db.query.teamsPeople.findMany({
        columns: { name: true },
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { approvedAt: { isNull: true }, leftOn: { isNull: true } },
      }),
      readWaitingProposals(db, { organizationId, take: MOST_PROPOSALS }),
      db.query.teamsTrainings.findMany({
        orderBy: (row) => [desc(row.updatedAt), asc(row.id)],
        where: {
          OR: [
            { state: "draft" },
            {
              OR: [{ askKeeperOn: { lte: today } }, { cardId: { isNotNull: true } }],
              state: "ready",
            },
          ],
        },
        with: {
          editions: { columns: { courseId: true, id: true } },
          keeper: { columns: { id: true, name: true } },
        },
      }),
      db.query.teamsNotes.findMany({
        orderBy: (row) => [asc(row.createdAt), asc(row.id)],
        where: { answeredAt: { isNull: true }, toId: personId },
      }),
      readDue({ db, personId }, today),
      readSignatures(db, { now, organizationId }),
      readOtherLanguages(db, now),
    ],
  );

  const titles = await db.query.teamsTrainings.findMany({
    columns: { id: true, title: true },
    where: { id: { in: notes.flatMap(({ trainingId }) => trainingId ?? []) } },
  });

  const blank = await listBlankCourses(
    trainings.flatMap(({ editions }) => editions.map(({ courseId }) => courseId)),
  );

  return [
    ...(waiting.length > 0
      ? [{ kind: "join" as const, names: waiting.map(({ name }) => name) }]
      : []),
    // Somebody waits for an answer, so it never falls under courses.
    ...notes
      .filter(({ kind }) => kind !== "feedback")
      .map(({ id, trainingId, words }) => ({
        id,
        kind: "note" as const,
        title: titles.find((training) => training.id === trainingId)?.title ?? null,
        words,
      })),
    ...toProposalRow(proposals),
    ...due,
    ...(signatures.count > 0 ? [{ ...signatures, kind: "signatures" as const }] : []),
    ...otherLanguages,
    ...trainings.flatMap((training) => toCourseRow(training, { blank, today })),
  ];
}

export const seeHome = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeHome",
  needs: "runs",
  output: z.object({
    decisions: z.array(decisionSchema),
    more: z.int(),
    newPeople: z.object({ day: z.date(), people: z.array(personSchema) }).nullable(),
    people: z.int(),
    today: z.date(),
    trainings: z.int(),
    weeks: z.array(z.int()),
  }),
  reach: "people",
  run: async ({ actor: { organizationId, personId }, db, now }) => {
    const { today } = await readToday(db, now);
    const until = new Date(today.getTime() + STARTS_WITHIN_DAYS * MS_PER_DAY);

    const [decisions, starting, weeks, people, trainings] = await Promise.all([
      readDecisions({ db, now, organizationId, personId }, today),
      db.query.teamsPeople.findMany({
        columns: { firstDay: true, id: true, name: true },
        orderBy: (row) => [asc(row.firstDay), asc(row.name)],
        where: {
          approvedAt: { isNotNull: true },
          firstDay: { gt: today, lte: until },
          leftOn: { isNull: true },
        },
      }),
      countLearners(db, { periodDays: DAYS_PER_WEEK, periods: WEEKS, today }),
      db.countThere(),
      db.$count(tables.teamsTrainings),
    ]);

    const day = starting[0]?.firstDay ?? null;
    const lookOf = await db.findLooks(starting.map(({ id }) => id));

    return {
      decisions: decisions.slice(0, MOST_ROWS),
      more: Math.max(0, decisions.length - MOST_ROWS),
      newPeople: day && {
        day,
        people: starting
          .filter(({ firstDay }) => Number(firstDay) === Number(day))
          .map(({ id, name }) => ({ id, look: lookOf(id), name })),
      },
      people,
      today,
      trainings,
      weeks,
    };
  },
  tool: false,
});
