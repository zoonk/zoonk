import "server-only";
import {
  type FirstStopPractice,
  writeFirstStopPractice,
} from "@zoonk/ai/tasks/brands/write-first-stop-practice";
import { type QuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { db, jsonAt } from "@zoonk/db";
import { hasFinishedLesson } from "../../lesson-player/_utils/lesson-runs";
import { type LibraryProvenance } from "../../library/_utils/library-rows";
import { PRACTICE_KEY_END } from "../../library/_utils/made-here";
import { toCheckStep } from "../../library/explanations/explanation-steps";
import { saveExplanationLesson } from "../../library/explanations/save-explanation";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { onlyLearner } from "../../library/private-to";
import { createOwnSkill } from "./_utils/own-skill";
import { type FirstStopTarget, readFirstStopOwner } from "./first-stop-target";

function getPracticeKey(key: string): string {
  return `${key}${PRACTICE_KEY_END}`;
}

export type WrittenPractice = { practice: FirstStopPractice; provenance: LibraryProvenance };

export async function writePractice({
  analytics,
  explanation,
  target,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  explanation: QuickExplanation;
  target: FirstStopTarget;
  workflowRunId: string;
}): Promise<WrittenPractice> {
  const { userId } = await readFirstStopOwner(target);

  const { data, provenance } = await writeFirstStopPractice({
    analytics: toContentAnalytics({ analytics, scope: onlyLearner(userId), workflowRunId }),
    explanation,
    language: target.language,
  });

  return { practice: data, provenance };
}

/** Off the plan: it's offered only while the plan's next lesson is still being written. */
export async function savePractice({
  explanation,
  target,
  workflowRunId,
  written: { practice, provenance },
}: {
  explanation: QuickExplanation;
  target: FirstStopTarget;
  workflowRunId: string;
  written: WrittenPractice;
}): Promise<void> {
  if (practice.questions.length === 0 || practice.title === "") {
    return;
  }

  const key = getPracticeKey(target.key);
  const { userId } = await readFirstStopOwner(target);
  const scope = { language: target.language, ownerId: userId };

  const words = {
    description: explanation.description,
    goFurther: { overviewCourse: "", relatedQuestions: [] },
    recap: explanation.recap,
    title: practice.title,
  };

  await saveExplanationLesson({
    explanation: words,
    key,
    provenance,
    scope,
    skillId: await createOwnSkill({ explanation: words, key, provenance, ...scope }),
    steps: [
      ...practice.questions.map((question) => toCheckStep(question)),
      { content: { ideas: explanation.recap.map((text) => ({ text })) }, kind: "summary" },
    ],
    workflowRunId,
  });
}

/**
 * Practice for someone who reached a lesson before it was written: the questions on their own first
 * stop, until they've played them. Null outside a plan that has them.
 */
export async function findReadyPractice({
  lessonId,
  organizationId,
  userId,
}: {
  lessonId: string;
  organizationId?: string;
  userId: string;
}): Promise<{ lessonId: string; title: string } | null> {
  const stops = await db.query.planItems.findMany({
    columns: {},
    where: {
      RAW: (row) => jsonAt(row.facts, ["firstStop"]).eq(true),
      plan: {
        goal: { organizationId: organizationId ?? { isNotNull: true }, userId },
        items: { lessonId },
      },
    },
    with: { lesson: { columns: { identityKey: true } } },
  });

  const practice = await db.query.lessons.findFirst({
    columns: { id: true, title: true },
    orderBy: { createdAt: "desc" },
    where: {
      contentStatus: "completed",
      identityKey: {
        in: stops.flatMap(({ lesson }) => (lesson ? getPracticeKey(lesson.identityKey) : [])),
      },
      ownerId: userId,
    },
  });

  return practice && !(await hasFinishedLesson({ lessonId: practice.id, userId }))
    ? { lessonId: practice.id, title: practice.title }
    : null;
}
