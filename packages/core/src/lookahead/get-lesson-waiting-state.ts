import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { io } from "next/cache";
import { findReadyPractice } from "../brands/problems/first-stop-practice";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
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
  const holdsLesson = { plan: { items: { lessonId } } } satisfies Filter<"goals">;

  const item = await db.query.planItems.findFirst({
    columns: {},
    orderBy: { position: "asc" },
    where: {
      lesson: { contentStatus: "completed", id: { ne: lessonId } },
      plan: {
        goal: organizationId
          ? {
              ...goalsOf({ organizationId, userId }),
              OR: [{ currentFor: { organizationId, userId } }, holdsLesson],
            }
          : {
              OR: [
                { activeProfile: { userId } },
                { ...holdsLesson, organizationId: { isNotNull: true }, userId },
              ],
            },
      },
      status: "todo",
    },
    with: { lesson: { columns: { id: true, targetLanguage: true, title: true } } },
  });

  if (!item?.lesson) {
    return null;
  }

  const { id, targetLanguage, title } = item.lesson;

  return {
    kind: "lesson" as const,
    lessonId: id,
    title: await inLearnerScript(title, { language: targetLanguage, userId }),
  };
}

/** What else is ready where they're asking: a company's site offers only what's in a plan there. */
async function findReadyAlternative(waiting: Waiting): Promise<ReadyAlternative | null> {
  const { organizationId, userId } = waiting;

  const [lesson, practice, dueSkills] = await Promise.all([
    findNextReadyLesson(waiting),
    findReadyPractice(waiting),
    db.$count(
      tables.learnerSkills,
      matching.learnerSkills({
        due: { lte: new Date() },
        ...(organizationId && { skill: { planItems: { plan: { goal: goalsOf(waiting) } } } }),
        userId,
      }),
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
