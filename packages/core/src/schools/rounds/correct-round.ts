import "server-only";
import { sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { after } from "next/server";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { toSchoolTarget } from "../access/targets";
import { workInSchool } from "../access/work-in-school";
import { startFollowingRounds } from "../due/start-due-work";
import { writeSchoolHistory } from "../history/write-history";
import { sayRight, toRightKey } from "../tests/fix-key";
import { toDraftContent } from "../tests/hold-test";
import { type Key, findKeyChange } from "../tests/question-key";
import { reportWrongKey } from "../tests/report-wrong-key";
import { toJson } from "../work/to-json";
import { holdRoundTest, moveRoundOn, saveRoundTest } from "./hold-round";
import { type RoundRules } from "./round-rules";

/** Puts a key right in what the round asks. Every class's copy follows it, whoever has sat it included. */
async function correctRoundTest({
  by,
  db,
  now,
  questionId,
  right,
  roundTestId,
}: {
  by: RoundRules["fixed"][number]["by"];
  db: SchoolsDb;
  now: Date;
  questionId: string;
  right: number | null;
  roundTestId: string;
}) {
  const { round, test } = await holdRoundTest(db, roundTestId);
  const { questions, rules } = test;
  const question = questions.find(({ id }) => id === questionId);

  if (!question) {
    return null;
  }

  const isGiven = round.givenAt !== null;
  const { everyoneGetsPoints: _before, ...fixed } = toRightKey(question, right);

  await saveRoundTest(db, {
    content: toDraftContent(
      questions.map((one) => {
        if (one.id !== questionId) {
          return one;
        }

        return isGiven ? { ...fixed, everyoneGetsPoints: true as const } : fixed;
      }),
    ),
    id: roundTestId,
    ...(isGiven && {
      rules: toJson({
        ...rules,
        fixed: [
          ...rules.fixed.filter((one) => one.questionId !== questionId),
          { at: now.toISOString(), by, questionId, right },
        ],
      } satisfies RoundRules),
    }),
  });

  if (isGiven) {
    await moveRoundOn(db, { now, round });
  }

  const { gradeKey, subjectKey } = test;

  return {
    after: { gradeKey, right: sayRight(question, right), subjectKey, title: round.title },
    itemId: question.itemId,
  };
}

/** The office found the key of one of its questions wrong. Everyone gets the points, in every class. */
export const fixRoundKey = defineSchoolChange({
  area: "rounds",
  input: z.strictObject({
    questionId: uuidSchema(),
    /** Where the right choice is in the question's own order. Null when nobody can say. */
    right: z.int().min(0).nullable(),
    roundTestId: uuidSchema(),
  }),
  name: "fixRoundKey",
  output: z.object({ itemId: z.string().nullable() }),
  run: async ({ db, now }, { questionId, right, roundTestId }) => {
    const fixed = await correctRoundTest({ by: "office", db, now, questionId, right, roundTestId });

    return fixed
      ? { after: fixed.after, before: null, output: { itemId: fixed.itemId } }
      : refuse("otherQuestion");
  },
  starts: ({ output: { itemId } }, { right }) => {
    startFollowingRounds();

    if (itemId) {
      after(() => reportWrongKey({ itemId, right }));
    }
  },
  target: ({ roundTestId }) => ({ roundTest: roundTestId }),
});

/** A teacher said a key is wrong, and it isn't. It stays, nobody's points move, and their word is answered. */
export const keepRoundKey = defineSchoolChange({
  area: "rounds",
  input: z.strictObject({ questionId: uuidSchema(), roundTestId: uuidSchema() }),
  name: "keepRoundKey",
  output: z.object({}),
  run: async ({ db, now }, { questionId, roundTestId }) => {
    const { round, test } = await holdRoundTest(db, roundTestId);
    const { gradeKey, questions, rules, subjectKey } = test;

    if (!round.givenAt) {
      return refuse("notGiven");
    }

    if (!questions.some(({ id }) => id === questionId)) {
      return refuse("otherQuestion");
    }

    await saveRoundTest(db, {
      id: roundTestId,
      rules: toJson({
        ...rules,
        kept: [
          ...rules.kept.filter((one) => one.questionId !== questionId),
          { at: now.toISOString(), questionId },
        ],
      } satisfies RoundRules),
    });

    await moveRoundOn(db, { now, round });
    return { after: { gradeKey, subjectKey, title: round.title }, before: null, output: {} };
  },
  starts: () => startFollowingRounds(),
  target: ({ roundTestId }) => ({ roundTest: roundTestId }),
});

/** The rounds of one office that ask a question of the bank. */
function listAsking(db: SchoolsDb, itemId: string): Promise<{ id: string }[]> {
  const asked = JSON.stringify([{ itemId }]);

  return db.query.roundTests.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
    where: { RAW: ({ content }) => sql`${content} -> 'questions' @> ${asked}::jsonb` },
  });
}

/** A key of the bank's was wrong and we fixed it: every round of an office that asks it is put right, once each. */
export async function correctRoundQuestions({
  itemId,
  key,
  now,
  officeId,
}: {
  itemId: string;
  key: Key;
  now: Date;
  officeId: string;
}): Promise<void> {
  await workInSchool(officeId, async ({ db }) => {
    for (const { id: roundTestId } of await listAsking(db, itemId)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { test } = await holdRoundTest(db, roundTestId);
      const question = test.questions.find((one) => one.itemId === itemId);
      const change = question && findKeyChange(question, key);

      if (change) {
        const { id: questionId } = question;
        const asked = { db, now, questionId, right: change.right, roundTestId };
        // oxlint-disable-next-line no-await-in-loop -- The same.
        const fixed = await correctRoundTest({ ...asked, by: "zoonk" });

        // oxlint-disable-next-line no-await-in-loop -- The same.
        await writeSchoolHistory({
          db,
          entry: {
            action: "change",
            actor: null,
            after: fixed?.after ?? {},
            area: "rounds",
            before: null,
            capability: "fixRoundKey",
            target: toSchoolTarget(officeId),
          },
        });
      }
    }
  });
}
