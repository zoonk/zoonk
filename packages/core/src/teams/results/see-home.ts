import "server-only";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type PeopleDb } from "../access/company-db";
import { defineTeamsRead } from "../access/define-teams-capability";
import { hereOn } from "../people/_utils/is-away";
import { readToday } from "../people/_utils/read-today";
import { notExcusedOn } from "../work/_utils/not-excused";
import { countLearners } from "./_utils/count-learners";
import { countStates } from "./_utils/work-state";

const WEEKS = 8;
const WEEK_DAYS = 7;
const STARTS_WITHIN_DAYS = 7;
const DUE_WITHIN_DAYS = 21;
const MOST_ROWS = 6;

const personSchema = z.object({ id: uuidSchema(), name: z.string() });

/** Everything that waits for a person's yes, answer or eye, each with the work already done. */
const decisionSchema = z.discriminatedUnion("kind", [
  /** Somebody asked to join. */
  z.object({ kind: z.literal("join"), names: z.array(z.string()) }),
  /** What their AI asked for besides lessons. */
  z.object({ count: z.int(), kind: z.literal("proposals") }),
  /** A course nobody said yes to. */
  z.object({ id: uuidSchema(), kind: z.literal("draft"), title: z.string() }),
  /** A law's course that waits for what only the company can say, such as who to tell. */
  z.object({ id: uuidSchema(), kind: z.literal("yourPart"), title: z.string() }),
  /** The day came to ask whoever keeps it if it's still right. */
  z.object({
    id: uuidSchema(),
    keeper: z.string().nullable(),
    kind: z.literal("stillRight"),
    title: z.string(),
  }),
  /** What a law asks, with a day close by. */
  z.object({
    dueOn: z.date(),
    id: uuidSchema(),
    kind: z.literal("due"),
    title: z.string(),
    toGo: z.int(),
  }),
  /** "This isn't how we do it", or a question nobody answered. */
  z.object({
    id: uuidSchema(),
    kind: z.literal("note"),
    title: z.string().nullable(),
    words: z.string(),
  }),
]);

export type Decision = z.output<typeof decisionSchema>;

async function readDue(db: PeopleDb, today: Date): Promise<Decision[]> {
  const works = await db.teamsWork.findMany({
    orderBy: [{ dueOn: "asc" }, { training: { title: "asc" } }, { id: "asc" }],
    select: {
      doneOn: true,
      dueOn: true,
      personId: true,
      startedOn: true,
      training: { select: { id: true, title: true } },
    },
    where: {
      doneOn: null,
      dueOn: { lt: new Date(today.getTime() + DUE_WITHIN_DAYS * MS_PER_DAY) },
      person: { leftOn: null, ...hereOn(today) },
      training: { cardId: { not: null } },
      ...notExcusedOn(today),
    },
  });

  return [...Map.groupBy(works, ({ training }) => training?.id ?? "").values()].flatMap((them) => {
    const [first] = them;

    return first?.training && first.dueOn
      ? [
          {
            dueOn: first.dueOn,
            id: first.training.id,
            kind: "due" as const,
            title: first.training.title,
            toGo: countStates(them).people,
          },
        ]
      : [];
  });
}

async function readDecisions(
  { db, personId }: { db: PeopleDb; personId: string },
  today: Date,
): Promise<Decision[]> {
  const [waiting, proposals, trainings, notes, due] = await Promise.all([
    db.teamsPerson.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { name: true },
      where: { approvedAt: null, leftOn: null },
    }),
    db.teamsProposal.count({ where: { state: "waiting" } }),
    db.teamsTraining.findMany({
      include: { editions: { select: { id: true } }, keeper: { select: { id: true, name: true } } },
      orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
      where: { OR: [{ state: "draft" }, { askKeeperOn: { lte: today }, state: "ready" }] },
    }),
    db.teamsNote.findMany({
      orderBy: { createdAt: "asc" },
      where: { answeredAt: null, toId: personId },
    }),
    readDue(db, today),
  ]);

  const titles = await db.teamsTraining.findMany({
    select: { id: true, title: true },
    where: { id: { in: notes.flatMap(({ trainingId }) => trainingId ?? []) } },
  });

  return [
    ...(waiting.length > 0
      ? [{ kind: "join" as const, names: waiting.map(({ name }) => name) }]
      : []),
    ...(proposals > 0 ? [{ count: proposals, kind: "proposals" as const }] : []),
    ...due,
    ...trainings.map(({ cardId, editions, id, keeper, state, title }): Decision => {
      if (state === "draft") {
        return { id, kind: cardId && editions.length === 0 ? "yourPart" : "draft", title };
      }

      return { id, keeper: keeper?.name ?? null, kind: "stillRight", title };
    }),
    ...notes
      .filter(({ kind }) => kind !== "feedback")
      .map(({ id, trainingId, words }) => ({
        id,
        kind: "note" as const,
        title: titles.find((training) => training.id === trainingId)?.title ?? null,
        words,
      })),
  ];
}

/** What needs a decision from whoever runs it, and how many people learned something each week. */
export const seeHome = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeHome",
  needs: "runs",
  output: z.object({
    decisions: z.array(decisionSchema),
    /** Rows left out of `decisions`. */
    more: z.int(),
    /** Whoever starts within a week. */
    newPeople: z.object({ day: z.date(), people: z.array(personSchema) }).nullable(),
    people: z.int(),
    today: z.date(),
    trainings: z.int(),
    /** People who started or finished something, this week last. */
    weeks: z.array(z.int()),
  }),
  reach: "people",
  run: async ({ actor: { personId }, db, now }) => {
    const { today } = await readToday(db, now);
    const until = new Date(today.getTime() + STARTS_WITHIN_DAYS * MS_PER_DAY);

    const [decisions, starting, weeks, people, trainings] = await Promise.all([
      readDecisions({ db, personId }, today),
      db.teamsPerson.findMany({
        orderBy: [{ firstDay: "asc" }, { name: "asc" }],
        select: { firstDay: true, id: true, name: true },
        where: { approvedAt: { not: null }, firstDay: { gt: today, lte: until }, leftOn: null },
      }),
      countLearners(db, { periodDays: WEEK_DAYS, periods: WEEKS, today }),
      db.teamsStay.count({ where: { toDay: null } }),
      db.teamsTraining.count(),
    ]);

    const day = starting[0]?.firstDay ?? null;

    return {
      decisions: decisions.slice(0, MOST_ROWS),
      more: Math.max(0, decisions.length - MOST_ROWS),
      newPeople: day && {
        day,
        people: starting
          .filter(({ firstDay }) => Number(firstDay) === Number(day))
          .map(({ id, name }) => ({ id, name })),
      },
      people,
      today,
      trainings,
      weeks,
    };
  },
  tool: false,
});
