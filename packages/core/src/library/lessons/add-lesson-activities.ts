import "server-only";
import {
  type PlannedActivityChange,
  getLessonActivityPlanVersion,
  type planLessonActivities,
} from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { prisma } from "@zoonk/db";
import { listPlannerTemplates } from "../activities/writer-templates";
import {
  type LanguageDraftState,
  checkLanguageDraft,
  prepareLanguageDraft,
  readLanguageDraftKey,
  writeLanguageDraft,
} from "../language/add-language-activities";
import {
  type StoredLesson,
  checkStage,
  done,
  findLesson,
  planStage,
  reviewStage,
  skipped,
  writeStage,
} from "./_utils/lesson-activity-stages";
import { readLessonRepairBase } from "./_utils/lesson-repair-base";
import { loadPublishedLessonInputs } from "./_utils/lesson-writing-inputs";
import { type ActivityFinding } from "./_utils/review-activities";
import { type WrittenActivity, type writeActivities } from "./_utils/written-activities";
import { CURRENT_STEPS, readStagedLessonVersion } from "./lesson-versions";

type Analytics = Parameters<typeof planLessonActivities>[0]["analytics"];

type ScreenEntry =
  | { id: string }
  | {
      content: object;
      idea: number | null;
      kind: "activity";
      picture?: { alt: string; parts?: readonly string[]; prompt: string };
      skillId?: string;
    };

export type LessonActivitiesDraft =
  | { lessonId: string; status: "skipped"; reason: string }
  | {
      lessonId: string;
      status: "drafted";
      /** Each added activity: its screen number, from 1, and template. */
      added: { screen: number; template: string }[];
      dropped: string[];
      /** What the check found on the lesson's other screens, which this fix leaves as they are. */
      findings: ActivityFinding[];
      /** Absent for a language lesson, which has no plan. */
      setPlan?: LessonSpec;
      setScreens: { screens: ScreenEntry[]; version: number };
      reason: string;
    };

type Plan = { changes: PlannedActivityChange[]; spec: LessonSpec };

/** What a lesson's planned activities were drafted from, carried from one stage to the next. */
type Source = { key: string; lessonId: string };

/**
 * Where drafting one lesson stands between model calls. Each `advanceLessonActivitiesDraft` makes
 * at most one, so a workflow step runs one advance, and `costUsd` adds up what the calls cost.
 */
export type LessonActivitiesDraftState = { costUsd: number } & (
  | { stage: "start"; lessonId: string }
  | ({ stage: "plan" } & Source)
  | ({ stage: "write"; plan: Plan; firstTry: WrittenActivity[] | null } & Source)
  | ({
      stage: "check";
      plan: Plan;
      firstTry: WrittenActivity[] | null;
      indexes: number[];
      model: string;
      written: Awaited<ReturnType<typeof writeActivities>>["written"];
    } & Source)
  | ({ stage: "review"; plan: Plan; activities: WrittenActivity[] } & Source)
  | LanguageDraftState
  | { stage: "done"; lessonId: string; key: string | null; outcome: LessonActivitiesDraft }
);

export type FinishedLessonActivitiesDraft = Extract<LessonActivitiesDraftState, { stage: "done" }>;

async function findSkipReason(lessonId: string, lesson: StoredLesson | null) {
  if (!lesson || lesson.ownerId || lesson.visibility === "private") {
    return "Not a Library lesson.";
  }

  if (lesson.contentStatus !== "completed" || lesson.steps.length === 0) {
    return "Not written yet.";
  }

  return (await readStagedLessonVersion(lessonId))
    ? "A new version is waiting to replace it."
    : null;
}

type Path = { key: string; path: "lesson" | "language" } | { skip: string };

/**
 * What the draft would be made from, or why the lesson can't get one. `key` fingerprints it: a
 * language lesson's words and sentences count, since its writer reads them.
 */
async function readPath(lessonId: string): Promise<Path> {
  const lesson = await findLesson(lessonId);
  const skip = await findSkipReason(lessonId, lesson);

  if (!lesson || skip) {
    return { skip: skip ?? "Not a Library lesson." };
  }

  const base = await readLessonRepairBase({ lessonId, version: lesson.steps[0]?.version ?? 1 });

  if (!base) {
    return { skip: "Not written yet." };
  }

  if (lesson.targetLanguage) {
    return prepareLanguageDraft({ base, lessonId });
  }

  const inputs = await loadPublishedLessonInputs(lessonId);

  if (!inputs) {
    return { skip: "Has no lesson plan, as a challenge lesson." };
  }

  if (inputs.spec.screens.length !== lesson.steps.length) {
    return { skip: "Its screens no longer follow its plan one to one." };
  }

  return { key: base, path: "lesson" };
}

/**
 * The planner a lesson's draft came from, kept with the draft so a lesson it skipped is planned again
 * once its prompt or templates change. A drafted lesson keeps replaying the fix its job may still
 * export. A language lesson has no planner.
 */
function readPlannerVersion(path: Extract<Path, { key: string }>): string | null {
  return path.path === "lesson" ? getLessonActivityPlanVersion(listPlannerTemplates()) : null;
}

/**
 * The fingerprint a draft of the lesson would carry now, without the checks drafting it needs: a
 * draft whose fingerprint differs was made from content that changed since.
 */
export async function readLessonActivitiesSource(lessonId: string): Promise<string | null> {
  const lesson = await prisma.lesson.findUnique({
    select: {
      steps: { select: { version: true }, take: 1, where: CURRENT_STEPS },
      targetLanguage: true,
    },
    where: { id: lessonId },
  });

  const base = lesson
    ? await readLessonRepairBase({ lessonId, version: lesson.steps[0]?.version ?? 1 })
    : null;

  if (!lesson || !base) {
    return null;
  }

  return lesson.targetLanguage ? readLanguageDraftKey({ base, lessonId }) : base;
}

type SavedDraft = LessonActivitiesDraft & { planner?: string | null };

function isSavedDraft(stored: unknown): stored is SavedDraft {
  return typeof stored === "object" && stored !== null && "status" in stored;
}

async function start(lessonId: string): Promise<LessonActivitiesDraftState> {
  const path = await readPath(lessonId);

  if ("skip" in path) {
    return done({ costUsd: 0, key: null, lessonId, outcome: skipped(lessonId, path.skip) });
  }

  const saved = await prisma.lessonActivityDraft.findUnique({
    select: { draft: true },
    where: { source: { base: path.key, lessonId } },
  });

  const draft: unknown = saved?.draft;

  if (
    isSavedDraft(draft) &&
    (draft.status === "drafted" || (draft.planner ?? null) === readPlannerVersion(path))
  ) {
    const { planner: _planner, ...outcome } = draft;
    return done({ costUsd: 0, key: path.key, lessonId, outcome });
  }

  const stage = path.path === "language" ? "languageWrite" : "plan";
  return { costUsd: 0, key: path.key, lessonId, stage };
}

/**
 * For a Library lesson written before lessons practised a skill by doing it: the planner picks which
 * of its practice screens become the activity built for the skill, the writer writes only those (once
 * more those whose content or programs fail), and the lesson check reviews the result. A language
 * lesson gets the dialogue and pattern table it lacks instead. Each call takes one stage and makes at
 * most one model call, so a workflow step runs each. A lesson drafted before, unchanged since,
 * replays its draft; one the planner skipped is planned again once the planner changes. Nothing
 * changes in the lesson: a staff person proposes the fix and another approves it.
 */
export function advanceLessonActivitiesDraft({
  analytics,
  state,
}: {
  analytics?: Analytics;
  state: LessonActivitiesDraftState;
}): Promise<LessonActivitiesDraftState> {
  switch (state.stage) {
    case "start":
      return start(state.lessonId);
    case "plan":
      return planStage(state, analytics);
    case "write":
      return writeStage(state, analytics);
    case "check":
      return checkStage(state);
    case "review":
      return reviewStage(state, analytics);
    case "languageWrite":
      return writeLanguageDraft({ analytics, state });
    case "languageCheck":
      return checkLanguageDraft({ analytics, state });
    case "done":
      return Promise.resolve(state);
    default:
      return state satisfies never;
  }
}

/**
 * Keeps a finished draft so drafting the lesson again replays it, unless the lesson changed while
 * it was drafted, which makes it skipped. A draft that failed isn't kept, so it's drafted again.
 */
export async function saveLessonActivitiesDraft(
  state: FinishedLessonActivitiesDraft,
): Promise<LessonActivitiesDraft> {
  const { key, lessonId, outcome } = state;

  if (key === null) {
    return outcome;
  }

  const path = await readPath(lessonId);

  if (!("key" in path) || path.key !== key) {
    return skipped(lessonId, "It changed while it was drafted. Draft it again.");
  }

  const draft = { ...outcome, planner: readPlannerVersion(path) };

  await prisma.lessonActivityDraft.upsert({
    create: { base: key, draft, lessonId },
    update: { draft },
    where: { source: { base: key, lessonId } },
  });

  return outcome;
}
