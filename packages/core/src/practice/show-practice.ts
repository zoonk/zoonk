import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange, defineOwnRead } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { notThere, refuse } from "../teams/access/teams-answer";
import { oweMessage } from "../teams/messages/owe-message";
import { readRun } from "./practice-run";
import { readEnd } from "./see-practice";

const DAYS_SHOWN = 30;

/** The copy a lead reads. It holds nothing that leads back to the run it came from. */
export const shownWordsSchema = z.object({
  how: z.enum(["agreed", "fedUp", "outOfTime", "personLeft"]),
  lines: z.array(z.object({ side: z.enum(["person", "other"]), words: z.string() })),
  /** Who the made-up person was. */
  other: z.string(),
  title: z.string(),
});

const namedSchema = z.object({ id: uuidSchema(), name: z.string() });

async function readShowable({ db, runId }: { db: OwnDb; runId: string }) {
  const open = await readRun(db, runId);
  const end = readEnd(open);
  const how = shownWordsSchema.shape.how.safeParse(end?.how);

  if (!how.success || open.run.channel === "colleague" || open.page.tryOf) {
    return refuse("notToShow");
  }

  return { how: how.data, open };
}

async function findAssignment({ db, workId }: { db: OwnDb; workId: string | null }) {
  const work = workId ? await db.teamsWork.findFirst({ where: { id: workId } }) : null;
  return work ? db.teamsAssignment.findFirst({ where: { id: work.assignmentId } }) : null;
}

/** Who this person can show one to, whoever gave it first, and who already has it. */
export const seeWhoToShow = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "seeWhoToShow",
  output: z.object({ people: z.array(namedSchema) }),
  run: async ({ actor, db }, { runId }) => {
    const { run } = await readRun(db, runId);
    const assignment = await findAssignment({ db, workId: run.workId });
    const known = await db.colleagues.findMany({ orderBy: [{ name: "asc" }, { id: "asc" }] });
    const others = known.filter(({ id }) => id !== actor.personId);
    const isGiver = ({ id }: { id: string }) => id === assignment?.givenById;

    return {
      people: [
        ...others.filter((other) => isGiver(other)),
        ...others.filter((other) => !isGiver(other)),
      ],
    };
  },
});

/** Sends a copy of the words of one practice to one person, for 30 days. */
export const showPractice = defineOwnChange({
  input: z.strictObject({ runId: uuidSchema(), toId: uuidSchema() }),
  name: "showPractice",
  output: z.object({ shownId: uuidSchema() }),
  run: async ({ actor, db, now, tx }, { runId, toId }) => {
    const { how, open } = await readShowable({ db, runId });
    const to = await db.colleagues.findFirst({ where: { id: toId } });

    if (!to || to.id === actor.personId) {
      return notThere();
    }

    const assignment = await findAssignment({ db, workId: open.run.workId });
    const { person, title } = open.page.scene;

    const shown = await db.teamsShownPractice.create({
      data: {
        assignmentId: assignment?.showOne ? assignment.id : null,
        situationId: open.run.situationId,
        toId,
        until: new Date(now.getTime() + DAYS_SHOWN * MS_PER_DAY),
        words: shownWordsSchema.parse({
          how,
          lines: open.lines.filter(({ isDropped }) => !isDropped),
          other: person.name,
          title,
        }),
      },
    });

    await oweMessage(tx, { about: shown.id, kind: "shown", personId: toId });
    return { shownId: shown.id };
  },
});

/** Takes one back: whoever could read it can't anymore. */
export const takePracticeBack = defineOwnChange({
  input: z.strictObject({ shownId: uuidSchema() }),
  name: "takePracticeBack",
  output: z.object({ shownId: uuidSchema() }),
  run: async ({ db }, { shownId }) => {
    const { count } = await db.teamsShownPractice.deleteMany({ where: { id: shownId } });
    return count === 0 ? notThere() : { shownId };
  },
});

const myShownSchema = z.object({
  answer: z.string().nullable(),
  /** The line the answer is beside. */
  answerLine: z.int().nullable(),
  id: uuidSchema(),
  situationId: z.string().nullable(),
  to: z.string(),
  until: z.date(),
  words: shownWordsSchema,
});

/** What somebody is showing now, each with what was said back. */
export const listMyShown = defineOwnRead({
  input: z.strictObject({}),
  name: "listMyShown",
  output: z.object({ shown: z.array(myShownSchema) }),
  run: async ({ db, now }) => {
    const [shown, names] = await Promise.all([
      db.teamsShownPractice.findMany({
        orderBy: [{ createdAt: "desc" }],
        where: { until: { gt: now } },
      }),
      db.names.findMany(),
    ]);

    return {
      shown: shown.map(({ answer, answerLine, id, situationId, toId, until, words }) => ({
        answer,
        answerLine,
        id,
        situationId,
        to: names.find((person) => person.id === toId)?.name ?? "",
        until,
        words: shownWordsSchema.parse(words),
      })),
    };
  },
});
