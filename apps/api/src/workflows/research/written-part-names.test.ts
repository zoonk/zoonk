import { translateExamWords } from "@zoonk/ai/tasks/research/translate-exam-words";
import { UnusableOutputError } from "@zoonk/ai/unusable-output";
import { recordSubjectQuestions } from "@zoonk/core/library/exams/record-subject-questions";
import {
  ensureGoalExamWords,
  listOwedExamWords,
} from "@zoonk/core/library/exams/words/ensure-exam-words";
import { checkedExamPublication } from "@zoonk/core/library/exams/words/exam-publication";
import {
  loadLearnerBlueprint,
  loadLearnerExamCaptionReader,
} from "@zoonk/core/library/exams/words/learner-exam";
import { db, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { EGE_ROW } from "../../../../../packages/core/src/library/exams/words/_test-utils/ege-exam";
import {
  OWN_NAME,
  PAPER_WORDS,
  SHARED_PAPER,
  WRITTEN_PART,
} from "../../../../../packages/core/src/library/exams/words/_test-utils/shared-paper";
import { taskResult } from "../_test-utils/recorded-outputs";
import { sessionPreparationWorkflow } from "../sessions/session-preparation-workflow";
import { publishWithExamWords } from "./publish-exam-words";
import { ensureExamWords } from "./steps/exam-words-steps";

const JOINT_PAPER = "Prova Objetiva e Prova Discursiva";

function structureNamed({ paper, subject }: { paper: string; subject: string }) {
  const { mock, subjects } = SHARED_PAPER.structure;

  return {
    ...SHARED_PAPER.structure,
    mock: mock && { ...mock, sections: mock.sections.map((row) => ({ ...row, name: paper })) },
    subjects: [
      ...subjects,
      {
        citation: { passage: "", sourceId: "notice" },
        group: null,
        name: subject,
        questions: null,
        topics: [],
        weight: null,
      },
    ],
  };
}

async function learnerOf({
  area,
  examBlueprintId,
  language,
}: {
  area: string;
  examBlueprintId: string;
  language: string;
}) {
  const { id: userId } = await userFixture();
  const goal = await goalFixture({ examBlueprintId, kind: "exam", language, userId });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: [
        {
          area,
          lessons: 1,
          name: "Write a full solution",
          outcome: true,
          round: 0,
          skillId: crypto.randomUUID(),
        },
      ],
    },
  });

  return { goal, plan };
}

const asShared = { analytics: { contentScope: "shared" as const }, wait: "later" as const };

describe("the sweep names written parts that share their paper's name", () => {
  it("prepares a goal without renaming its plan for an optional written-part name", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({
      ...EGE_ROW,
      language: "pt",
      structure: structureNamed({ paper: JOINT_PAPER, subject: "Prova Discursiva" }),
    });

    const key = { examBlueprintId, language: "pt" };
    const { goal, plan } = await learnerOf({ ...key, area: JOINT_PAPER });

    await expect(
      sessionPreparationWorkflow({ goalId: goal.id, lessonsAskedAt: null, userId: goal.userId }),
    ).resolves.toMatchObject({ status: "prepared" });

    await expect(db.query.plans.findFirst({ where: { id: plan.id } })).resolves.toMatchObject({
      graph: plan.graph,
      version: plan.version,
    });

    await expect(listOwedExamWords(null)).resolves.toContainEqual(key);
  });

  it("writes only that name for an exam worded before, once, while its learners never wait for it", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({
      ...EGE_ROW,
      structure: SHARED_PAPER.structure,
    });

    const key = { examBlueprintId, language: "en" };

    await db
      .insert(tables.examBlueprintWords)
      .values({ ...key, wordedAt: new Date(), words: PAPER_WORDS });

    const { plan } = await learnerOf({ ...key, area: "Exam Paper" });

    await ensureGoalExamWords(key);

    expect(translateExamWords).not.toHaveBeenCalled();

    await expect(loadLearnerBlueprint({ ...key, wording: "store" })).resolves.toMatchObject({
      structure: { mock: { sections: [{ name: "Exam Paper" }, { name: "Exam Paper" }] } },
    });

    await expect(listOwedExamWords(null)).resolves.toContainEqual(key);

    vi.mocked(translateExamWords).mockResolvedValue(
      taskResult({ words: { [WRITTEN_PART]: OWN_NAME } }),
    );

    await ensureExamWords({ ...asShared, ...key });

    expect(
      vi
        .mocked(translateExamWords)
        .mock.calls.flatMap(([{ lines }]) => lines.map(({ text }) => text)),
    ).toStrictEqual([WRITTEN_PART]);

    await expect(db.query.plans.findFirst({ where: { id: plan.id } })).resolves.toMatchObject({
      graph: { skills: [{ area: OWN_NAME }] },
    });

    await expect(listOwedExamWords(null)).resolves.not.toContainEqual(key);
  });

  it("names it without a model call when the exam lists that test, in the documents' own language too", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({
      ...EGE_ROW,
      language: "pt",
      structure: structureNamed({ paper: JOINT_PAPER, subject: "Prova Discursiva" }),
    });

    const key = { examBlueprintId, language: "pt" };
    const { plan } = await learnerOf({ ...key, area: JOINT_PAPER });

    await expect(listOwedExamWords(null)).resolves.toContainEqual(key);

    await ensureExamWords({ ...asShared, ...key });

    expect(translateExamWords).not.toHaveBeenCalled();

    await expect(loadLearnerBlueprint({ ...key, wording: "store" })).resolves.toMatchObject({
      name: EGE_ROW.name,
      structure: {
        mock: {
          sections: [{ name: JOINT_PAPER }, { name: JOINT_PAPER, ownName: "Prova Discursiva" }],
        },
        rules: EGE_ROW.structure.rules,
      },
    });

    await expect(db.query.plans.findFirst({ where: { id: plan.id } })).resolves.toMatchObject({
      graph: { skills: [{ area: "Prova Discursiva" }] },
    });

    await expect(listOwedExamWords(null)).resolves.not.toContainEqual(key);
  });

  it("finds a paper whose two headings differ only in spacing, and keeps its captions readable", async () => {
    const structure = structureNamed({ paper: JOINT_PAPER, subject: "Prova Discursiva" });

    const exam = await examBlueprintFixture({
      ...EGE_ROW,
      language: "pt",
      structure: {
        ...structure,
        mock: structure.mock && {
          ...structure.mock,
          sections: structure.mock.sections.map((section) =>
            section.kind === "written"
              ? { ...section, name: "Prova Objetiva  e Prova Discursiva" }
              : section,
          ),
        },
      },
    });

    const key = { examBlueprintId: exam.id, language: "pt" };
    await learnerOf({ ...key, area: "Алгебра" });

    await expect(listOwedExamWords(null)).resolves.toContainEqual(key);

    const say = await loadLearnerExamCaptionReader({ blueprint: exam, language: "pt" });

    expect(say({ kind: "cutoffCaption", text: "Edital de abertura" })).toBe("Edital de abertura");
  });

  it("holds up neither a learner's goal nor an exam update when a name can't be written", async () => {
    const { id: examBlueprintId } = await examBlueprintFixture({
      ...EGE_ROW,
      language: "pt",
      structure: SHARED_PAPER.structure,
    });

    const key = { examBlueprintId, language: "pt" };
    const { goal } = await learnerOf({ ...key, area: "Алгебра" });

    vi.mocked(translateExamWords).mockRejectedValue(new UnusableOutputError("No usable name"));

    await expect(ensureExamWords({ goalId: goal.id })).resolves.toBe(false);
    expect(translateExamWords).not.toHaveBeenCalled();

    await expect(ensureExamWords({ ...asShared, ...key })).resolves.toBe(false);

    await publishWithExamWords(
      (deferred) =>
        checkedExamPublication(() =>
          recordSubjectQuestions({
            board: null,
            deferred,
            edition: "2027",
            examBlueprintId,
            questions: [8],
            source: null,
            subjects: ["Алгебра"],
          }),
        ),
      { contentScope: "shared" },
      "later",
    );

    expect(translateExamWords).toHaveBeenCalledOnce();

    await expect(loadLearnerBlueprint({ ...key, wording: "store" })).resolves.toMatchObject({
      structure: { pastQuestions: { edition: "2027" } },
    });
  });
});
