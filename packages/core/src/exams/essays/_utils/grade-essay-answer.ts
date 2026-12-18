import { type WritingEvidence, gradeWritingEvidence } from "@zoonk/ai/tasks/grading/grade-essay";
import "server-only";
import { type Item, type TransactionClient } from "@zoonk/db";
import { countWords } from "@zoonk/utils/string";
import {
  type RecordedOutcome,
  type RefusedOutcome,
  recordAnswerOnce,
} from "../../../learner/_utils/answer-once";
import { creditWrittenSkills } from "../../../learner/written-evidence";
import { loadLearnerBlueprint } from "../../../library/exams/words/learner-exam";
import { listBlueprintWritingTasks } from "../../../sessions/_utils/writing-block-tasks";
import { handedInSql } from "../../mocks/_utils/handed-in-mock";
import {
  type SavedWritingResult,
  type WritingConditions,
  writtenAnswerSchema,
} from "../writing-contract";
import {
  WRITING_CHARACTERS_PER_LINE,
  WRITING_MAX_CHARACTERS_PER_LINE,
  countWritingLines,
} from "../writing-lines";
import { type WritingGrader, isNumericWritingRubric } from "../writing-rubric-policy";
import { type EssayContent, readEssayContent } from "./essay-content";
import { getWritingAttemptId } from "./writing-attempt-id";
import { applyWritingArithmetic, buildWritingFeedback } from "./writing-feedback";
import { compareWritingProgress } from "./writing-progress";
import { getScoringRowKinds, getWritingGraderSheet } from "./writing-sheet";
import { indexWritingTasks } from "./writing-task-positions";
import { findSignedLine } from "./writing-zero";

const GOOD_SHARE = 0.6;

export async function gradeWriting({
  analytics,
  content,
  language,
  previous,
  text,
}: {
  analytics?: Parameters<typeof gradeWritingEvidence>[0]["analytics"];
  content: EssayContent;
  language: string;
  /** The grade of the version just before this one, which a rewrite's progress is measured from. */
  previous: SavedWritingResult | null;
  text: string;
}): Promise<SavedWritingResult & { estimatedLines: number; grader?: WritingGrader }> {
  const basis = content.writing;

  const { estimatedLines, ignoredFrom } = countWritingLines({
    charactersPerLine: WRITING_CHARACTERS_PER_LINE,
    limit: basis.lines,
    maxCharactersPerLine: WRITING_MAX_CHARACTERS_PER_LINE,
    text,
  });

  const eligible = ignoredFrom === null ? text : text.slice(0, ignoredFrom);

  if (countWords(eligible) < basis.minimumWords || eligible.trim().length === 0) {
    const signedLine = findSignedLine(eligible);

    const evidence: WritingEvidence = {
      awards: [],
      criteria: [],
      elements: [],
      errors: [],
      limits: [],
      nextStep: null,
      zeroKind: signedLine ? "identification" : null,
      zeroQuote: signedLine,
    };

    const feedback = buildWritingFeedback({ basis, eligible, evidence, ignoredFrom });

    const result = applyWritingArithmetic({
      basis,
      belowWordFloor: true,
      context: content.context,
      eligible,
      estimatedLines,
      evidence,
      feedback,
      numeric: isNumericWritingRubric(basis),
    });

    return {
      ...result,
      estimatedLines,
      progress: compareWritingProgress({ current: result, previous }),
    };
  }

  const { data: evidence, provenance } = await gradeWritingEvidence({
    analytics,
    context: content.context,
    keyPoints: content.keyPoints,
    language,
    question: content.question,
    ...getWritingGraderSheet(basis),
    text: eligible,
  });

  const feedback = buildWritingFeedback({ basis, eligible, evidence, ignoredFrom });

  const grade = applyWritingArithmetic({
    basis,
    context: content.context,
    eligible,
    estimatedLines,
    evidence,
    feedback,
    numeric: provenance ? isNumericWritingRubric(basis, provenance) : false,
  });

  const grader = provenance && { model: provenance.model, promptVersion: provenance.promptVersion };

  return {
    ...grade,
    estimatedLines,
    progress: compareWritingProgress({ current: grade, previous }),
    ...(grade.kind === "points" && grader && { grader }),
  };
}

export type EssayGradeConditions = Omit<WritingConditions, "estimatedLines">;

type RecordGrade = {
  durationMs: number;
  item: Item;
  studySessionId: string | null;
  text: string;
  timeZone: string;
  userId: string;
} & { activeBlockId?: string; mockExamId?: string };

type AdmittedGrade = RecordGrade & {
  conditions: EssayGradeConditions;
  grade: Awaited<ReturnType<typeof gradeWriting>>;
  mockPrompt?: ReturnType<typeof writtenAnswerSchema.parse>["mockPrompt"];
  task: Awaited<ReturnType<typeof loadPromptTask>>;
};

async function confirmAdmission(
  tx: TransactionClient,
  { activeBlockId, conditions, item, mockExamId, studySessionId, userId }: AdmittedGrade,
) {
  const admission = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM writing_admissions
    WHERE id = ${conditions.admissionId}::uuid AND user_id = ${userId}::uuid
      AND ${item.id}::uuid = ANY(item_ids)
    FOR SHARE
  `;

  if (admission.length === 0) {
    return false;
  }

  if (conditions.origin === "mock" && mockExamId) {
    const finished = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM mock_exams
      WHERE id = ${mockExamId}::uuid AND user_id = ${userId}::uuid
        AND ${handedInSql}
        AND conditions->>'writingAdmissionId' = ${conditions.admissionId}
      FOR SHARE
    `;

    return finished.length > 0;
  }

  if (conditions.origin === "block" && activeBlockId && studySessionId && !mockExamId) {
    const blocks = await tx.$queryRaw<{ id: string }[]>`
      SELECT block.id FROM study_session_blocks AS block
      INNER JOIN study_sessions AS session ON session.id = block.session_id
      WHERE block.id = ${activeBlockId}::uuid AND session.id = ${studySessionId}::uuid
        AND session.user_id = ${userId}::uuid
        AND (block.status = 'active' OR (block.status = 'completed' AND ${conditions.version} = 'rewrite'))
        AND block.kind = 'produce' AND block.payload->'writing'->>'admissionId' = ${conditions.admissionId}
        AND block.payload->'itemIds'->>0 = ${item.id}
      FOR SHARE OF block
    `;

    return blocks.length > 0;
  }

  return false;
}

export async function loadPromptTask(item: Item, taskKey: string) {
  const blueprint = item.examBlueprintId
    ? await loadLearnerBlueprint({
        examBlueprintId: item.examBlueprintId,
        language: item.language,
        wording: "store",
      })
    : null;

  const tasks = listBlueprintWritingTasks(blueprint);

  return {
    part: tasks.find(({ key }) => key === taskKey)?.section ?? null,
    writingTask: indexWritingTasks(tasks).get(taskKey),
  };
}

export async function recordEssayGrade(
  input: AdmittedGrade,
): Promise<RecordedOutcome | RefusedOutcome<"blockNotActive">> {
  const {
    conditions,
    durationMs,
    grade: { grader, ...grade },
    item,
    mockExamId,
    mockPrompt,
    studySessionId,
    task,
    text,
    timeZone,
    userId,
  } = input;

  const attemptId = getWritingAttemptId({ admissionId: conditions.admissionId, itemId: item.id });
  const basis = readEssayContent(item)?.writing;

  if (!basis || (grade.kind === "points" && !isNumericWritingRubric(basis, grader))) {
    throw new Error("The writing grade is incompatible with its scoring basis.");
  }

  const writtenConditions = { ...conditions, estimatedLines: grade.estimatedLines };

  const share =
    grade.kind === "points" ? (grade.total.low + grade.total.high) / 2 / grade.max : null;

  return recordAnswerOnce({
    answer: {
      answer: {
        conditions: writtenConditions,
        examBlueprintId: item.examBlueprintId,
        grade,
        ...(grader && { grader }),
        itemId: item.id,
        ...(mockPrompt && { mockPrompt }),
        text,
        writing: writtenAnswerSchema.shape.writing.parse({
          ...basis,
          part: basis.part ?? task.part,
          ...(grade.kind === "points" && { rowKinds: getScoringRowKinds(basis) }),
        }),
        ...(task.writingTask && { writingTask: task.writingTask }),
      },
      attemptId,
      graded: { durationMs, isCorrect: share !== null && share >= GOOD_SHARE, score: share },
      itemId: item.id,
      language: item.language,
      mockExamId,
      purpose: "learning",
      studySessionId,
      timeZone,
      userId,
    },
    refuse: async (tx: TransactionClient) =>
      (await confirmAdmission(tx, input)) ? null : ("blockNotActive" as const),
    withAnswer: (tx: TransactionClient) =>
      creditWrittenSkills({ attemptId, conditions: writtenConditions, grade, item, tx }),
  });
}
