import { type ExamBlueprint, db, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { signInStaffWithPasskey, withApproval } from "../../_test-utils/staff-approval";
import { EMPTY_BLUEPRINT_CONTENT } from "./empty-blueprint-content";
import { toReadingIdentity } from "./exam-identity";
import { joinExams } from "./join-exams";
import { lockExam } from "./lock-exam";
import {
  type ExamWriteResult,
  mergeExamForAdmin,
  mergeExamJobForAdmin,
  moveExamJobForAdmin,
} from "./manage-exams";
import { updateExamBlueprint } from "./save-exam-blueprint";

/** Signs staff in and runs their write, approved with their passkey as Admin does. */
async function asStaff<Input>(
  write: (input: Input) => Promise<ExamWriteResult>,
  input: Input,
): Promise<ExamWriteResult> {
  const { key } = await signInStaffWithPasskey();
  return withApproval(key, (approval) => write({ ...input, approval }));
}

function examPage(examId: string) {
  return courseFixture({ examId, format: "exam", isPublished: true, visibility: "public" });
}

/** Someone who finished a lesson, a mock and the exam itself on this notice. */
async function learnerOn(reading: Pick<ExamBlueprint, "id">) {
  const [user, skill, lesson] = await Promise.all([
    userFixture(),
    skillFixture(),
    libraryLessonFixture(),
  ]);

  const study = { examBlueprintId: reading.id, userId: user.id };
  const goal = await goalFixture({ ...study, kind: "exam" });
  const owned = { ...study, goalId: goal.id };

  const [plan, item, mock, result] = await Promise.all([
    planFixture({
      goalId: goal.id,
      items: [{ completedAt: new Date(), lessonId: lesson.id, skillId: skill.id, status: "done" }],
    }),
    itemFixture({ examBlueprintId: reading.id, skillId: skill.id }),
    db
      .insert(tables.mockExams)
      .values({ ...owned, conditions: {}, sectionStartedAt: new Date() })
      .returning()
      .then(foundRow),
    db
      .insert(tables.examResults)
      .values({ ...owned, examName: "Concurso", passed: true })
      .returning()
      .then(foundRow),
  ]);

  return { goal, item, lesson, mock, plan, result, user };
}

/** The notice each thing the learner did is kept with, their finished lessons, and whether their plan is owed again. */
async function readStudy({
  goal,
  item,
  mock,
  plan,
  result,
}: Awaited<ReturnType<typeof learnerOn>>) {
  const notice = { columns: { examBlueprintId: true } } as const;

  const [study, question, sitting, reported, finished, owed] = await Promise.all([
    db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    db.query.items.findFirst({ ...notice, where: { id: item.id } }).then(foundRow),
    db.query.mockExams.findFirst({ ...notice, where: { id: mock.id } }).then(foundRow),
    db.query.examResults.findFirst({ ...notice, where: { id: result.id } }).then(foundRow),
    db.query.planItems.findMany({ where: { planId: plan.id, status: "done" } }),
    db.query.followUps.findFirst({ where: { key: goal.id, kind: "rebuildGoalCurriculum" } }),
  ]);

  return {
    examId: study.examId,
    lessonIds: finished.map(({ lessonId }) => lessonId),
    notices: [study, question, sitting, reported].map(({ examBlueprintId }) => examBlueprintId),
    // One the learner didn't ask for takes nothing from their allowance.
    rebuilds: isJsonObject(owed?.input) && owed.input.unasked === true,
  };
}

describe(mergeExamForAdmin, () => {
  it("moves everyone on the copy to the exam that stays, with what they did, and leads the copy's page there", async () => {
    const [kept, copy] = await Promise.all([
      examBlueprintFixture({ role: "Técnico" }),
      examBlueprintFixture({ role: "Técnico" }),
    ]);

    const [keptPage, copyPage, learner] = await Promise.all([
      examPage(kept.examId),
      examPage(copy.examId),
      learnerOn(copy),
    ]);

    await expect(
      asStaff(mergeExamForAdmin, { fromId: copy.examId, intoId: kept.examId }),
    ).resolves.toStrictEqual({ examId: kept.examId, learners: 1, status: "done" });

    await expect(readStudy(learner)).resolves.toStrictEqual({
      examId: kept.examId,
      lessonIds: [learner.lesson.id],
      notices: [kept.id, kept.id, kept.id, kept.id],
      rebuilds: true,
    });

    await expect(db.query.courses.findFirst({ where: { id: copyPage.id } })).resolves.toMatchObject(
      { examId: null, listedAsId: keptPage.id },
    );

    await expect(db.query.exams.findFirst({ where: { id: copy.examId } })).resolves.toMatchObject({
      mergedIntoId: kept.examId,
    });
  });

  it("keeps a job only the copy has, with its learners' plans and page as they are", async () => {
    const [kept, copy] = await Promise.all([
      examBlueprintFixture({ role: "Técnico" }),
      examBlueprintFixture({ role: "Auditor" }),
    ]);

    const [page, learner] = await Promise.all([examPage(copy.examId), learnerOn(copy)]);

    await asStaff(mergeExamForAdmin, { fromId: copy.examId, intoId: kept.examId });

    await expect(readStudy(learner)).resolves.toStrictEqual({
      examId: kept.examId,
      lessonIds: [learner.lesson.id],
      notices: [copy.id, copy.id, copy.id, copy.id],
      rebuilds: false,
    });

    await expect(db.query.courses.findFirst({ where: { id: page.id } })).resolves.toMatchObject({
      examId: kept.examId,
      listedAsId: null,
    });
  });
});

describe(joinExams, () => {
  it("leaves one exam when two writes merge a pair into each other at once", async () => {
    const exams = await Promise.all([
      examBlueprintFixture({ role: "Clerk" }),
      examBlueprintFixture({ role: "Analyst" }),
    ]);

    const [first = "", second = ""] = exams.map(({ examId }) => examId).toSorted();
    const gate = holdLock({ lock: (tx) => lockExam(tx, first) });
    const holder = await gate.pid;

    const merges = Promise.all([
      joinExams({ fromId: first, intoId: second }),
      joinExams({ fromId: second, intoId: first }),
    ]);

    await waitForBlockedStatement(holder, /FROM exams WHERE id/u, 2).finally(() => gate.release());
    await gate.done;

    expect((await merges).filter(Boolean)).toHaveLength(1);

    await expect(
      db.query.exams.findMany({
        where: { id: { in: [first, second] }, mergedIntoId: { isNull: true } },
      }),
    ).resolves.toHaveLength(1);
  });
});

describe(mergeExamJobForAdmin, () => {
  it("joins a job read under two names, never jobs of two exams", async () => {
    const source = await sourceFixture();
    const auditor = await examBlueprintFixture({ role: "Auditor" });

    const [analyst, elsewhere, translated] = await Promise.all([
      examBlueprintFixture({ examId: auditor.examId, role: "Analista" }),
      examBlueprintFixture({ role: "Auditor" }),
      examBlueprintFixture({ examId: auditor.examId, language: "es", role: "Auditor" }),
    ]);

    const learner = await learnerOn(analyst);

    await expect(
      asStaff(mergeExamJobForAdmin, { fromId: analyst.id, intoId: elsewhere.id }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      asStaff(mergeExamJobForAdmin, { fromId: analyst.id, intoId: translated.id }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      asStaff(mergeExamJobForAdmin, { fromId: analyst.id, intoId: auditor.id }),
    ).resolves.toMatchObject({ learners: 1, status: "done" });

    await expect(readStudy(learner)).resolves.toMatchObject({
      notices: [auditor.id, auditor.id, auditor.id, auditor.id],
      rebuilds: true,
    });

    // A check that was reading its notice meanwhile doesn't bring it back.
    await expect(
      updateExamBlueprint({
        content: EMPTY_BLUEPRINT_CONTENT,
        identity: toReadingIdentity(analyst),
        provenance: generatedProvenance({ generatedAt: new Date() }),
        sourceId: source.id,
      }),
    ).resolves.toBeNull();
  });
});

describe(moveExamJobForAdmin, () => {
  it("gives a job read for the wrong exam an exam of its own, and never empties one", async () => {
    const kept = await examBlueprintFixture({ role: "Técnico" });
    const moved = await examBlueprintFixture({ examId: kept.examId, role: "Diplomata" });
    const learner = await learnerOn(moved);
    const name = `Concurso ${crypto.randomUUID()}`;

    const result = await asStaff(moveExamJobForAdmin, { examBlueprintId: moved.id, name });
    const exam = foundRow(await db.query.exams.findFirst({ where: { name } }));

    expect(result).toStrictEqual({ examId: exam.id, learners: 1, status: "done" });

    await expect(readStudy(learner)).resolves.toMatchObject({
      examId: exam.id,
      notices: [moved.id, moved.id, moved.id, moved.id],
      rebuilds: false,
    });

    await expect(
      asStaff(moveExamJobForAdmin, { examBlueprintId: kept.id, intoId: exam.id }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });
});
