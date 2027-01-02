import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { makeHeardItem } from "../_test-utils/heard-item";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInWithSchoolSession } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeTest, draftTest } from "../tests/draft-test";
import { giveTest } from "../tests/give-test";
import { listCandidates } from "../tests/list-candidates";
import { seeTestToTake } from "../tests/own-test";
import { seeTest } from "../tests/see-test";
import { startTest } from "../tests/take-test";
import { giveWork } from "./give-work";
import { answerPractice, seePractice, startPractice } from "./practice";

const IVY = ["Ivy", "Reed"] as const;
const NOA = ["Noa", "Lind"] as const;
const SIX = 6;
const EIGHT = 8;

describe("questions for a child who doesn't read yet", () => {
  let heard: Awaited<ReturnType<typeof makeHeardItem>>;
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let skillId: string;

  const asIvy = async <T>(act: () => Promise<T>): Promise<T> => {
    await signInWithSchoolSession({ personId: school.personId(IVY), schoolId: school.schoolId });

    const result = await act();
    await school.signIn();
    return result;
  };

  const give = (className: string) =>
    changeSchool(giveWork, {
      classSubjectId: school.subjectId(className, "math"),
      dueOn: null,
      enrollmentIds: [],
      work: { itemIds: [heard.id], kind: "practice", skillId },
    });

  beforeEach(async () => {
    forbidAi();

    school = await makeOneSchool({
      classes: [
        { grade: "1", name: "1A", students: [IVY], subjects: ["math"] },
        { grade: "3", name: "3A", students: [NOA], subjects: ["math"] },
      ],
      // Students sign in only where two people are named to answer them.
      staff: [{ name: ["Carl", "Yoon"], role: "counselor" }],
    });

    ({ id: skillId } = await skillFixture());
    heard = await makeHeardItem({ skillId });
  });

  it("are asked of nobody who reads, and whoever can't is asked nothing else", async () => {
    await expect(listCandidates({ age: EIGHT, skillIds: [skillId] })).resolves.toStrictEqual([]);
    await expect(give("3A")).resolves.toMatchObject({ reason: "tooOldForThem" });

    const { id: read } = await itemFixture({ skillId, stage: "children" });
    const forEight = await listCandidates({ age: EIGHT, skillIds: [skillId] });
    const forSix = await listCandidates({ age: SIX, skillIds: [skillId] });

    expect(forEight.map(({ id }) => id)).toStrictEqual([read]);
    expect(forSix.map(({ id }) => id)).toStrictEqual([heard.id]);
  });

  it("say in practice what each picture is and why, and never which is right before an answer", async () => {
    const { assignmentId } = await ready(give("1A"));

    await asIvy(async () => {
      const seen = await ready(askSchool(seePractice, { assignmentId }));
      const [question] = seen.questions;
      const right = question?.options?.indexOf(heard.names[0]) ?? -1;

      expect(question?.heard?.answers[right]?.audioUrl).toContain(encodeURIComponent("a duck"));
      expect(question?.heard?.answers).toHaveLength(2);
      expect(JSON.stringify(seen)).not.toMatch(/isCorrect|It's a duck/u);

      const { workId } = await ready(changeSchool(startPractice, { assignmentId }));

      const { feedback } = await ready(
        changeSchool(answerPractice, {
          answer: { selectedIndex: right },
          durationMs: 1000,
          questionId: question?.questionId ?? "",
          submissionId: randomUUID(),
          workId,
        }),
      );

      expect(feedback).toMatchObject({ correctAnswer: { selectedIndex: right }, isCorrect: true });
    });
  });

  it("make a test only a screen can ask, which says no key, no reason and no id of the bank", async () => {
    const { assignmentId } = await ready(
      changeSchool(draftTest, {
        asks: [{ itemId: heard.id }],
        classSubjectId: school.subjectId("1A", "math"),
        isFirst: false,
        title: "Who swims",
      }),
    );

    await ready(changeSchool(changeTest, { assignmentId, change: { kind: "way", way: "paper" } }));

    await expect(ready(askSchool(seeTest, { assignmentId }))).resolves.toMatchObject({
      isHeard: true,
      offersCards: false,
      way: "screens",
    });

    const today = (await ready(askSchool(seeTest, { assignmentId }))).today;

    await ready(
      changeSchool(giveTest, { assignmentId, when: { day: today, ends: null, starts: null } }),
    );

    await asIvy(async () => {
      await ready(changeSchool(startTest, { assignmentId }));
      const test = await ready(askSchool(seeTestToTake, { assignmentId }));
      const [question] = test.open?.questions ?? [];

      expect(test.isHeard).toBe(true);

      expect(question?.heard?.answers.map(({ reasonAudioUrl }) => reasonAudioUrl)).toStrictEqual([
        null,
        null,
      ]);

      expect(JSON.stringify(test)).not.toMatch(/isCorrect|reason"|It's/u);
      expect(JSON.stringify(test)).not.toContain(heard.id);
    });
  });

  it("stay out while a picture waits to be checked again, before anybody is offered them", async () => {
    const item = foundRow(await db.query.items.findFirst({ where: { id: heard.id } }));
    const [assetId = ""] = /(?<="assetId":")[^"]+/u.exec(JSON.stringify(item.content)) ?? [];

    await db
      .update(tables.mediaAssets)
      .set({ checkOwedAt: new Date() })
      .where(eq(tables.mediaAssets.id, assetId));

    await expect(listCandidates({ age: SIX, skillIds: [skillId] })).resolves.toStrictEqual([]);
  });

  it("stay out while a line has no voice, since nobody could hear it", async () => {
    const { id } = await makeHeardItem({ isVoiced: false, skillId });

    const { assignmentId } = await ready(
      changeSchool(draftTest, {
        asks: [{ itemId: id }, { itemId: heard.id }],
        classSubjectId: school.subjectId("1A", "math"),
        isFirst: false,
        title: "One is silent",
      }),
    );

    const { questions } = await ready(askSchool(seeTest, { assignmentId }));

    expect(questions.map(({ itemId }) => itemId)).toStrictEqual([heard.id]);
  });
});
