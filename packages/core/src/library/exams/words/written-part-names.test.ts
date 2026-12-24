import { countRows, prisma, toJson } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { addExamWords } from "./_test-utils/add-exam-words";
import { EGE_ROW } from "./_test-utils/ege-exam";
import { OWN_NAME, PAPER_WORDS, SHARED_PAPER, WRITTEN_PART } from "./_test-utils/shared-paper";

function skill(area: string, outcome: boolean) {
  return { area, lessons: 1, name: area, outcome, round: 0, skillId: crypto.randomUUID() };
}

describe("naming a written part learners already study under its paper's name", () => {
  it("moves their plan, schedule, answers and mocks to its name, and the paper's questions keep theirs", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({
      ...EGE_ROW,
      structure: SHARED_PAPER.structure,
    });

    await prisma.orm.public.ExamBlueprintWords.create({
      examBlueprintId,
      language: "en",
      wordedAt: new Date(),
      words: PAPER_WORDS,
    });

    const { id: userId } = await userFixture();
    const goal = await goalFixture({ examBlueprintId, kind: "exam", language: "en", userId });

    const plan = await planFixture({
      goalId: goal.id,
      graph: { skills: [skill("Algebra", false), skill("Exam Paper", true)] },
      settings: { skippedAreas: ["Exam Paper"] },
    });

    const lesson = await planItemFixture({
      facts: { subject: { area: "Exam Paper", extra: false } },
      planId: plan.id,
      status: "testedOut",
    });

    const session = await studySessionFixture({ goalId: goal.id, userId });

    const answer = await prisma.orm.public.Attempt.create({
      answer: {
        examBlueprintId,
        itemId: crypto.randomUUID(),
        writing: { part: "Exam Paper", subject: "Algebra" },
      },
      durationMs: 1000,
      fromLesson: false,
      hour: 9,
      isCorrect: true,
      localDate: new Date("2026-12-01"),
      studySessionId: session.id,
      userId,
      weekday: 1,
    });

    const mockOf = (conditions: object) =>
      prisma.orm.public.MockExam.create({
        conditions: toJson(conditions),
        examBlueprintId,
        goalId: goal.id,
        sectionStartedAt: new Date(),
        userId,
      });

    const [both, written] = await Promise.all([
      mockOf({
        sections: [{ essays: ["essay"], itemIds: ["item"], name: "Exam Paper", questions: 20 }],
        writtenParts: [{ name: "Exam Paper", tasks: [] }],
      }),
      mockOf({ sections: [{ essays: ["essay"], itemIds: [], name: "Exam Paper", questions: 0 }] }),
    ]);

    await addExamWords({
      exam: SHARED_PAPER,
      examBlueprintId,
      language: "en",
      words: { [WRITTEN_PART]: OWN_NAME },
    });

    await expect(prisma.orm.public.Plan.where({ id: plan.id }).first()).resolves.toMatchObject({
      graph: { skills: [{ area: "Algebra" }, { area: OWN_NAME }] },
      settings: { skippedAreas: [OWN_NAME] },
    });

    await expect(
      prisma.orm.public.PlanItem.where({ id: lesson.id }).first(),
    ).resolves.toMatchObject({ facts: { subject: { area: OWN_NAME, extra: false } } });

    await expect(countRows(prisma.orm.public.FollowUp.where({ userId }))).resolves.toBe(0);

    await expect(prisma.orm.public.Attempt.where({ id: answer.id }).first()).resolves.toMatchObject(
      { answer: { writing: { part: OWN_NAME, subject: "Algebra" } } },
    );

    await expect(prisma.orm.public.MockExam.where({ id: both.id }).first()).resolves.toMatchObject({
      conditions: {
        sections: [{ name: "Exam Paper" }],
        writtenParts: [{ name: OWN_NAME, scoringName: "Exam Paper" }],
      },
    });

    await expect(
      prisma.orm.public.MockExam.where({ id: written.id }).first(),
    ).resolves.toMatchObject({ conditions: { sections: [{ name: OWN_NAME }] } });
  });
});
