import "server-only";
import {
  type ItemScopeContext,
  type PlanScopeContext,
  type SubjectScopeContext,
  type TutorScreenContext,
} from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { db } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { findLessonConnection } from "../../plans/load-goal-connections";
import { type LessonQuestionContextInput, type LessonScopeContextInput } from "../contract";
import { buildCallContextSnapshot } from "./call-context-snapshot";
import { buildChapterContextSnapshot } from "./chapter-context-snapshot";
import { buildItemContextSnapshot } from "./item-context-snapshot";
import { loadTutorSources } from "./lesson-tutor-sources";
import { buildLibraryQuestionContextSnapshot } from "./library-context-snapshot";
import { buildMockContextSnapshot } from "./mock-context-snapshot";
import { buildPlanContextSnapshot } from "./plan-context-snapshot";
import { loadQuestionLessonContext } from "./question-access";
import { buildSubjectContextSnapshot } from "./subject-context-snapshot";
import { type TutorSubject } from "./tutor-subject";
import { findSubjectGoal } from "./tutored-goal";

const INVALID_CONTEXT = { status: "invalidContext" } as const;

async function loadScreenSubject(subject: Exclude<TutorSubject, { kind: "plan" }>) {
  if (subject.kind !== "lesson") {
    return subject;
  }

  return { ...subject, lesson: await loadQuestionLessonContext(subject.lesson) };
}

type ScreenSubject = Awaited<ReturnType<typeof loadScreenSubject>>;

type ScreenSnapshot =
  | typeof INVALID_CONTEXT
  | {
      contextSnapshot: TutorScreenContext;
      status: "ready";
      stepId: string | null;
      stepNumber: number | null;
    };

function isLessonContext(context: LessonQuestionContextInput): context is LessonScopeContextInput {
  return context.kind === "lesson" || context.kind === "step" || context.kind === "answer";
}

/** Item and subject questions require their owning goal's plan. */
function needsGoalPlan(
  context: TutorScreenContext,
): context is ItemScopeContext | SubjectScopeContext {
  return context.scope.kind === "item" || context.scope.kind === "subject";
}

function toScreenSnapshot(contextSnapshot: TutorScreenContext | null): ScreenSnapshot {
  return contextSnapshot
    ? { contextSnapshot, status: "ready", stepId: null, stepNumber: null }
    : INVALID_CONTEXT;
}

async function buildScreenSnapshot({
  context,
  learner,
  subject,
}: {
  context: LessonQuestionContextInput;
  learner: LearnerScope;
  subject: ScreenSubject;
}): Promise<ScreenSnapshot> {
  if (subject.kind === "lesson") {
    if (!isLessonContext(context)) {
      return INVALID_CONTEXT;
    }

    const [screen, sources] = await Promise.all([
      buildLibraryQuestionContextSnapshot({ context, learner, lesson: subject.lesson }),
      loadTutorSources(subject.lesson),
    ]);

    return screen.status === "ready"
      ? { ...screen, contextSnapshot: { ...screen.contextSnapshot, ...sources } }
      : screen;
  }

  if (context.kind !== subject.kind) {
    return INVALID_CONTEXT;
  }

  switch (subject.kind) {
    case "call":
      return toScreenSnapshot(buildCallContextSnapshot(subject));
    case "chapter":
      return toScreenSnapshot(
        await buildChapterContextSnapshot({ chapterId: subject.chapterId, learner }),
      );
    case "mock":
      return toScreenSnapshot(
        await buildMockContextSnapshot({
          blockId: subject.blockId ?? subject.mockExamId,
          language: subject.language,
        }),
      );
    case "subject":
      return toScreenSnapshot(buildSubjectContextSnapshot(subject));
    case "item":
      return context.kind === "item"
        ? toScreenSnapshot(
            await buildItemContextSnapshot({ context, itemId: subject.item.id, learner }),
          )
        : INVALID_CONTEXT;
    default:
      return subject satisfies never;
  }
}

async function isOwnScreen(subject: ScreenSubject): Promise<boolean> {
  switch (subject.kind) {
    case "call":
      return true;
    case "lesson": {
      const { lesson } = subject;
      const chapter = lesson.homeChapter;

      return [lesson, chapter, chapter?.homeCourse].some((row) => row?.visibility === "private");
    }
    case "chapter": {
      const chapter = await db.query.chapters.findFirst({
        columns: { visibility: true },
        where: { id: subject.chapterId },
        with: { homeCourse: { columns: { visibility: true } } },
      });

      return [chapter, chapter?.homeCourse].some((row) => row?.visibility === "private");
    }
    case "item": {
      const item = await db.query.items.findFirst({
        columns: { teamOnly: true },
        where: { id: subject.item.id },
        with: { skill: { columns: { visibility: true } } },
      });

      return item?.teamOnly === true || item?.skill.visibility === "private";
    }
    case "mock":
    case "subject":
      return false;
    default:
      return subject satisfies never;
  }
}

async function buildScreenGoalSnapshot({
  learner,
  subject,
}: {
  learner: LearnerScope;
  subject: ScreenSubject;
}): Promise<{ goalId: string; lessonConnection: string | null; plan: PlanScopeContext } | null> {
  const goal = await findSubjectGoal({ learner, subject });

  if (!goal) {
    return null;
  }

  const [plan, lessonConnection] = await Promise.all([
    buildPlanContextSnapshot(goal),
    subject.kind === "lesson" ? findLessonConnection({ goal, lessonId: subject.lesson.id }) : null,
  ]);

  return plan ? { goalId: goal.id, lessonConnection, plan } : null;
}

/** Returned goalId must be saved on the question; later answer tools may act on that goal only. */
export async function buildTutorContextSnapshot({
  context,
  learner,
  subject,
}: {
  context: LessonQuestionContextInput;
  learner: LearnerScope;
  subject: TutorSubject;
}) {
  if (subject.kind === "plan") {
    const contextSnapshot =
      context.kind === "plan"
        ? await buildPlanContextSnapshot(subject.goal, { conversation: learner })
        : null;

    return contextSnapshot
      ? {
          contextSnapshot,
          goalId: subject.goal.id,
          status: "ready" as const,
          stepId: null,
          stepNumber: null,
        }
      : INVALID_CONTEXT;
  }

  const screenSubject = await loadScreenSubject(subject);

  const [screen, goalPlan, ownScreen] = await Promise.all([
    buildScreenSnapshot({ context, learner, subject: screenSubject }),
    buildScreenGoalSnapshot({ learner, subject: screenSubject }),
    isOwnScreen(screenSubject),
  ]);

  if (screen.status !== "ready") {
    return screen;
  }

  if (goalPlan) {
    const contextSnapshot = {
      ...goalPlan.plan,
      ...(goalPlan.lessonConnection && { lessonConnection: goalPlan.lessonConnection }),
      // Treat unmarked plans as private alongside the screen's own privacy mark.
      privateContent: ownScreen || goalPlan.plan.privateContent !== false,
      screen: screen.contextSnapshot,
    };

    return { ...screen, contextSnapshot, goalId: goalPlan.goalId };
  }

  const { contextSnapshot } = screen;

  // On a company's site a question belongs to one of its goals, or no read there could show it again.
  return learner.organizationId || needsGoalPlan(contextSnapshot)
    ? INVALID_CONTEXT
    : { ...screen, contextSnapshot, goalId: null };
}
