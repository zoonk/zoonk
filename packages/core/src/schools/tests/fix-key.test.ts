import { randomUUID } from "node:crypto";
import { count as countRows, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import {
  ANA,
  BO,
  type TestSchool,
  makeTestSchool,
  ready,
  toOptions,
} from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { assignmentContentSchemas } from "../work/assignment-content";
import { correctGivenQuestions } from "./correct-given-tests";
import { fixKey } from "./fix-key";
import { saveSheet } from "./save-sheet";
import { seeTest } from "./see-test";

describe("a question whose key was wrong", () => {
  let school: TestSchool;

  beforeEach(async () => {
    forbidAi();
    school = await makeTestSchool();
  });

  it("gives everyone its point, whoever's sheet comes later too, and counts what they know again", async () => {
    const assignmentId = await school.give();
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, ANA, { wrong: [0] })));

    const { layouts } = await school.paperOf(assignmentId);
    const [row] = layouts.A ?? [];
    const questionId = row?.questionId ?? "";
    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const missed = questions.find(({ id }) => id === questionId);
    const right = missed?.choices.findIndex(({ count }) => count > 0) ?? -1;

    await ready(changeSchool(fixKey, { assignmentId, questionId, right }));

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });

    // Read after the fix, wrong by the old key and by the new one.
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, BO)));

    await expect(school.scoreOf(assignmentId, BO)).resolves.toMatchObject({ got: 3, of: 3 });

    const answers = await school.within((client) =>
      client.query.workAnswers.findMany({
        columns: { personId: true, points: true, verdict: true },
        where: { assignmentId, questionKey: questionId },
      }),
    );

    expect(answers).toHaveLength(2);

    expect(answers).toContainEqual({ personId: school.personId(ANA), points: 1, verdict: "right" });

    const history = await school.within((client) =>
      client.$count(
        tables.schoolHistories,
        matching.schoolHistories({ capability: "fixKey", targetId: assignmentId }),
      ),
    );

    expect(history).toBe(1);
  });

  it("is put right in every class that was given it once the bank's own question is", async () => {
    const assignmentId = await school.give();
    const [itemId = ""] = school.itemIds;
    await ready(changeSchool(saveSheet, await school.fill(assignmentId, ANA)));

    await correctGivenQuestions(itemId);

    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });

    const { content } = foundRow(await db.query.items.findFirst({ where: { id: itemId } }));

    await db
      .update(tables.items)
      .set({ content: { ...(content as object), options: toOptions(3) } })
      .where(eq(tables.items.id, itemId));

    await correctGivenQuestions(itemId);
    await correctGivenQuestions(itemId);

    const { questions } = await ready(askSchool(seeTest, { assignmentId }));
    const fixed = questions.filter(({ fixedAt }) => fixedAt !== null);

    expect(fixed).toHaveLength(1);
    expect(fixed[0]?.choices.find(({ isRight }) => isRight)?.text).toBe("a bell");
    await expect(school.scoreOf(assignmentId, ANA)).resolves.toMatchObject({ got: 3, of: 3 });

    const history = await school.within((client) =>
      client.query.schoolHistories.findMany({
        where: { capability: "fixKey", targetId: assignmentId },
      }),
    );

    expect(history).toMatchObject([{ actorId: null }]);
  });

  it(
    "is put right for a class of 200 who already answered, in one go",
    { timeout: 60_000 },
    async () => {
      const many = Array.from(
        { length: 200 },
        (_, index) => ["Student", `Number ${index}`] as const,
      );

      school = await makeTestSchool({ more: many });
      const assignmentId = await school.give();
      const { layouts, sheets } = await school.paperOf(assignmentId);
      const questionId = layouts.A?.[0]?.questionId ?? "";

      // As the recorder leaves them: half right by the old key, and each one's own version.
      await school.within(async (client) => {
        const students = await client.query.enrollments.findMany({
          where: { classId: school.classId("6A") },
        });

        const { classId, content } = foundRow(
          await client.query.assignments.findFirst({ where: { id: assignmentId } }),
        );

        const { questions } = assignmentContentSchemas.test.parse(content);
        const question = questions.find(({ id }) => id === questionId);

        const right =
          question?.format === "multipleChoice"
            ? question.content.options.findIndex(({ isCorrect }) => isCorrect)
            : 0;

        const works = students.map(({ id, personId }) => ({
          assignmentId,
          classId,
          enrollmentId: id,
          id: randomUUID(),
          personId,
          state: "finished" as const,
          variant: sheets.find(({ enrollmentId }) => enrollmentId === id)?.variant ?? "A",
        }));

        await client.insert(tables.works).values(works);

        await client
          .insert(tables.workAnswers)
          .values(
            works.map(({ id, personId }, index) => ({
              answer: {
                durationMs: null,
                given: { selectedIndex: index % 2 === 0 ? right : (right + 1) % 4 },
                picked: null,
                score: null,
                teaches: false,
                usedHelp: false,
              },
              answeredAt: new Date(),
              assignmentId,
              personId,
              points: index % 2 === 0 ? 1 : 0,
              questionKey: questionId,
              skillId: school.skillId,
              submissionId: randomUUID(),
              verdict: index % 2 === 0 ? ("right" as const) : ("wrong" as const),
              via: "sheet" as const,
              workId: id,
            })),
          );
      });

      await ready(changeSchool(fixKey, { assignmentId, questionId, right: null }));

      const answers = await school.within((client) =>
        client
          .select({
            points: tables.workAnswers.points,
            total: countRows(),
            verdict: tables.workAnswers.verdict,
          })
          .from(tables.workAnswers)
          .where(matching.workAnswers({ assignmentId, questionKey: questionId }))
          .groupBy(tables.workAnswers.points, tables.workAnswers.verdict),
      );

      expect(answers).toStrictEqual([{ points: 1, total: 203, verdict: "notAnAnswer" }]);

      // With no key, nobody's answer says anything of what they know.
      const known = await school.within((client) =>
        client.$count(
          tables.masteries,
          matching.masteries({ reps: { gt: 0 }, skillId: school.skillId }),
        ),
      );

      expect(known).toBe(0);
    },
  );
});
