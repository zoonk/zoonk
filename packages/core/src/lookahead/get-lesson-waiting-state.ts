import "server-only";
import { type Filter, and, countRows, or, prisma } from "@zoonk/db";
import { io } from "next/cache";
import { findReadyPractice } from "../brands/problems/first-stop-practice";
import { goalsOf } from "../learner/_utils/learner-scope";
import {
  type LessonGenerationState,
  getLessonGenerationState,
  releaseStaleLessonClaims,
} from "../library/generation/lesson-generation-state";
import { findViewerLesson } from "./_utils/viewer-lesson";

type ReadyAlternative =
  | { kind: "lesson"; lessonId: string; title: string }
  | { dueSkills: number; kind: "review" };

type LessonWaitingState = {
  status: LessonGenerationState["status"];
  /** The run writing the lesson: stream `/v1/generations/{generationId}/events` for live progress. */
  generationId: string | null;
  /** Null when the lesson is ready, or when nothing else is ready either. */
  alternative: ReadyAlternative | null;
  /** A failed lesson its checks set aside: it's never written again, so there's nothing to retry. */
  setAside: boolean;
};

export type LessonWaitingResult =
  | { state: LessonWaitingState; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" }
  | { runId: string; status: "ended" }
  | { status: "unknown" };

type WriterObservation = { runId: string; status: "alive" } | { status: "ended" | "unknown" };

type ObserveWriter = (input: {
  lessonId: string;
  runId: string | null;
}) => Promise<WriterObservation>;

type Waiting = { lessonId: string; organizationId?: string; userId: string };

async function findNextReadyLesson({ lessonId, organizationId, userId }: Waiting) {
  const isAskedFor: Filter<"Goal"> = (goal, tools) => {
    const holdsLesson = goal.plan.some((plan) => plan.items.some({ lessonId }));

    return organizationId
      ? and(
          goalsOf({ organizationId, userId })(goal, tools),
          or(goal.currentFor.some({ organizationId, userId }), holdsLesson),
        )
      : or(
          goal.activeProfile.some({ userId }),
          and(holdsLesson, goal.organizationId.isNotNull(), goal.userId.eq(userId)),
        );
  };

  const item = await prisma.orm.public.PlanItem.where({ status: "todo" })
    .where((row) =>
      and(
        row.lesson.some((lesson) =>
          and(lesson.contentStatus.eq("completed"), lesson.id.neq(lessonId)),
        ),
        row.plan.some((plan) => plan.goal.some(isAskedFor)),
      ),
    )
    .orderBy((row) => row.position.asc())
    .select("id")
    .include("lesson", (lesson) => lesson.select("id", "title"))
    .first();

  return item?.lesson
    ? { kind: "lesson" as const, lessonId: item.lesson.id, title: item.lesson.title }
    : null;
}

/** What else is ready where they're asking: a company's site offers only what's in a plan there. */
async function findReadyAlternative(waiting: Waiting): Promise<ReadyAlternative | null> {
  const { organizationId, userId } = waiting;

  const [lesson, practice, dueSkills] = await Promise.all([
    findNextReadyLesson(waiting),
    findReadyPractice(waiting),
    countRows(
      prisma.orm.public.LearnerSkill.where((studied) =>
        and(
          studied.due.lte(new Date()),
          ...(organizationId
            ? [
                studied.skill.some((skill) =>
                  skill.planItems.some((planned) =>
                    planned.plan.some((plan) => plan.goal.some(goalsOf(waiting))),
                  ),
                ),
              ]
            : []),
          studied.userId.eq(userId),
        ),
      ),
    ),
  ]);

  if (lesson) {
    return lesson;
  }

  if (practice) {
    return { kind: "lesson", ...practice };
  }

  return dueSkills > 0 ? { dueSkills, kind: "review" } : null;
}

/** Without `observeWriter`, the state is the saved row's and names no run to follow. */
export async function getLessonWaitingState({
  lessonId,
  observeWriter,
}: {
  lessonId: string;
  observeWriter?: ObserveWriter;
}): Promise<LessonWaitingResult> {
  const viewer = await findViewerLesson(lessonId);

  if (viewer.status !== "ready") {
    return viewer;
  }

  // Next's io boundary keeps live request time out of prerendering.
  await io();

  const state = await getLessonGenerationState(lessonId);

  if (!state) {
    return { status: "notFound" };
  }

  if (state.status === "ready") {
    return {
      state: { alternative: null, generationId: null, setAside: false, status: "ready" },
      status: "ready",
    };
  }

  const setAside = state.status === "failed" && state.setAside;
  const owner = state.status === "generating" ? state.runId : null;

  const writer =
    observeWriter && !setAside ? await observeWriter({ lessonId, runId: owner }) : null;

  if (writer?.status === "unknown") {
    return { status: "unknown" };
  }

  if (writer?.status === "ended" && owner) {
    return { runId: owner, status: "ended" };
  }

  return {
    state: {
      alternative: await findReadyAlternative({ ...viewer, lessonId }),
      generationId: writer?.status === "alive" ? writer.runId : null,
      setAside,
      status: writer?.status === "alive" ? "generating" : state.status,
    },
    status: "ready",
  };
}

/** The API's live read: a claim whose writer has ended is released, then the lesson is read again. */
export async function readLiveLessonWaitingState(input: {
  lessonId: string;
  observeWriter: ObserveWriter;
}): Promise<LessonWaitingResult> {
  const result = await getLessonWaitingState(input);

  if (result.status !== "ended") {
    return result;
  }

  await releaseStaleLessonClaims({ lessonId: input.lessonId, staleRunId: result.runId });
  return getLessonWaitingState(input);
}
