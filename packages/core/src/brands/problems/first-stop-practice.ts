import "server-only";
import {
  type FirstStopPractice,
  writeFirstStopPractice,
} from "@zoonk/ai/tasks/brands/write-first-stop-practice";
import { type QuickExplanation } from "@zoonk/ai/tasks/explain/quick-explanation";
import { and, jsonAt, prisma } from "@zoonk/db";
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
  const stops = await prisma.orm.public.PlanItem.where((row, tools) =>
    and(
      jsonAt(tools, row.facts, ["firstStop"]).eq(true),
      row.plan.some((plan) =>
        and(
          plan.goal.some((goal) =>
            and(
              organizationId === undefined
                ? goal.organizationId.isNotNull()
                : goal.organizationId.eq(organizationId),
              goal.userId.eq(userId),
            ),
          ),
          plan.items.some((item) => item.lessonId.eq(lessonId)),
        ),
      ),
    ),
  )
    .select("id")
    .include("lesson", (lesson) => lesson.select("identityKey"))
    .all();

  const practice = await prisma.orm.public.Lesson.where((row) =>
    and(
      row.contentStatus.eq("completed"),
      row.identityKey.in(
        stops.flatMap(({ lesson }) => (lesson ? getPracticeKey(lesson.identityKey) : [])),
      ),
      row.ownerId.eq(userId),
    ),
  )
    .orderBy((row) => row.createdAt.desc())
    .select("id", "title")
    .first();

  return practice && !(await hasFinishedLesson({ lessonId: practice.id, userId }))
    ? { lessonId: practice.id, title: practice.title }
    : null;
}
