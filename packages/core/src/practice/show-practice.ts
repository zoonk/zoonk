import { isDeepStrictEqual } from "node:util";
import { practicePersonSchema } from "@zoonk/ai/tasks/practice/practice-page";
import { asc, desc, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineOwnChange, defineOwnRead } from "../teams/access/define-teams-capability";
import { type OwnDb } from "../teams/access/own-db";
import { notThere, refuse } from "../teams/access/teams-answer";
import { oweMessage } from "../teams/messages/owe-message";
import { shownPersonSchema } from "../teams/people/person-look-contract";
import { lockPeople } from "../teams/work/_utils/lock-people";
import { readRun } from "./practice-run";
import { readEnd } from "./see-practice";

const DAYS_SHOWN = 30;

/** It holds nothing that leads back to the run it came from. */
export const shownWordsSchema = z.object({
  how: z.enum(["agreed", "fedUp", "outOfTime", "personLeft"]),
  lines: z.array(z.object({ side: z.enum(["person", "other"]), words: z.string() })),
  person: practicePersonSchema,
  title: z.string(),
});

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
  const work = workId ? await db.query.teamsWorks.findFirst({ where: { id: workId } }) : null;
  return work ? db.query.teamsAssignments.findFirst({ where: { id: work.assignmentId } }) : null;
}

export const seeWhoToShow = defineOwnRead({
  input: z.strictObject({ runId: uuidSchema() }),
  name: "seeWhoToShow",
  output: z.object({ people: z.array(shownPersonSchema) }),
  run: async ({ actor, db }, { runId }) => {
    const { run } = await readRun(db, runId);
    const assignment = await findAssignment({ db, workId: run.workId });
    const known = await db.colleagues.findMany({ orderBy: (row) => [asc(row.name), asc(row.id)] });
    const others = known.filter(({ id }) => id !== actor.personId);
    const isGiver = ({ id }: { id: string }) => id === assignment?.givenById;

    const lookOf = await db.findLooks(others.map(({ id }) => id));

    const sorted = [
      ...others.filter((other) => isGiver(other)),
      ...others.filter((other) => !isGiver(other)),
    ];

    return { people: sorted.map(({ id, name }) => ({ id, look: lookOf(id), name })) };
  },
});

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

    const words = shownWordsSchema.parse({
      how,
      lines: open.lines.filter(({ isDropped }) => !isDropped),
      person,
      title,
    });

    const { organizationId, personId } = actor;
    await lockPeople(tx, { organizationId, personIds: [personId] });

    const waiting = await db.query.teamsShownPractices.findMany({
      where: { answeredAt: { isNull: true }, toId, until: { gt: now } },
    });

    // Shown again before it's answered, it's the same one.
    const same = waiting.find((shown) =>
      isDeepStrictEqual(shownWordsSchema.parse(shown.words), words),
    );

    if (same) {
      return { shownId: same.id };
    }

    const shown = foundRow(
      await db
        .insert(tables.teamsShownPractices)
        .values({
          assignmentId: assignment?.showOne ? assignment.id : null,
          situationId: open.run.situationId,
          toId,
          until: new Date(now.getTime() + DAYS_SHOWN * MS_PER_DAY),
          words,
        })
        .returning(),
    );

    await oweMessage(tx, { about: shown.id, kind: "shown", personId: toId });
    return { shownId: shown.id };
  },
});

export const takePracticeBack = defineOwnChange({
  input: z.strictObject({ shownId: uuidSchema() }),
  name: "takePracticeBack",
  output: z.object({ shownId: uuidSchema() }),
  run: async ({ db }, { shownId }) => {
    const count =
      (await db.delete(tables.teamsShownPractices).where({ id: shownId })).rowCount ?? 0;

    return count === 0 ? notThere() : { shownId };
  },
});

const myShownSchema = z.object({
  answer: z.string().nullable(),
  answerLine: z.int().nullable(),
  id: uuidSchema(),
  situationId: z.string().nullable(),
  to: shownPersonSchema,
  until: z.date(),
  words: shownWordsSchema,
});

export const listMyShown = defineOwnRead({
  input: z.strictObject({}),
  name: "listMyShown",
  output: z.object({ shown: z.array(myShownSchema) }),
  run: async ({ db, now }) => {
    const [shown, names] = await Promise.all([
      db.query.teamsShownPractices.findMany({
        orderBy: (row) => [desc(row.createdAt), desc(row.id)],
        where: { until: { gt: now } },
      }),
      db.names.findMany(),
    ]);

    const lookOf = await db.findLooks(shown.map(({ toId }) => toId));

    return {
      shown: shown.map(({ answer, answerLine, id, situationId, toId, until, words }) => ({
        answer,
        answerLine,
        id,
        situationId,
        to: {
          id: toId,
          look: lookOf(toId),
          name: names.find((person) => person.id === toId)?.name ?? "",
        },
        until,
        words: shownWordsSchema.parse(words),
      })),
    };
  },
});
