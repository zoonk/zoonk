import "server-only";
import {
  type PlannedActivityChange,
  type planLessonActivities,
} from "@zoonk/ai/tasks/lesson-spec/lesson-activity-plan";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { db, tables } from "@zoonk/db";
import { type ScreenList } from "../../content-fixes/handlers/lesson-screens/schema";
import {
  type LanguageDraftState,
  checkLanguageDraft,
  draftsLanguageAgain,
  prepareLanguageDraft,
  readLanguageDraftKey,
  writeLanguageDraft,
} from "../language/add-language-activities";
import {
  type LanguageTipDraftState,
  checkLanguageTipDraft,
  prepareLanguageTipDraft,
  writeLanguageTipDraft,
} from "../language/add-language-tip";
import { checkStage } from "./_utils/check-activities-stage";
import {
  type StoredLesson,
  done,
  findLesson,
  planStage,
  reviewPublishedStage,
  reviewStage,
  skipped,
  writeStage,
} from "./_utils/lesson-activity-stages";
import { readLessonRepairBase } from "./_utils/lesson-repair-base";
import { loadPublishedLessonInputs } from "./_utils/lesson-writing-inputs";
import { ACTIVITY_REJECTION_PREFIX, type ActivityFinding } from "./_utils/review-activities";
import { type WrittenActivity, type writeActivities } from "./_utils/written-activities";
import { CURRENT_STEPS, readStagedLessonVersion } from "./lesson-versions";

type Analytics = Parameters<typeof planLessonActivities>[0]["analytics"];

export type LessonDraftKind = "activities" | "tip";

export type ScreenEntry =
  | { content: object; idea: null; kind: "reply"; sentence: string; skillId: string }
  | { id: string }
  | {
      content: object;
      idea: number | null;
      kind: "activity";
      picture?: { alt: string; parts?: readonly string[]; prompt: string };
      skillId?: string;
    };

type Drafted = {
  lessonId: string;
  status: "drafted";
  /** What the check found on the lesson's other screens, which this fix leaves as they are. */
  findings: ActivityFinding[];
  reason: string;
};

export type LessonActivitiesDraft =
  | { lessonId: string; status: "skipped"; reason: string; findings?: ActivityFinding[] }
  | (Drafted & {
      /** Each added activity: its screen number, from 1, and template. */
      added: { screen: number; template: string }[];
      dropped: string[];
      /** Absent for a language lesson, which has no plan. */
      setPlan?: LessonSpec;
      setScreens: { screens: ScreenEntry[]; sentences?: ScreenList["sentences"]; version: number };
    })
  /** A grammar tip rewrites its explanation screen in place, so learners mid-lesson keep their place. */
  | (Drafted & { setStep: { content: object; id: string } });

type Plan = { changes: PlannedActivityChange[]; runId: string; spec: LessonSpec };

/** What a lesson's planned activities were drafted from, carried from one stage to the next. */
type Source = { key: string; lessonId: string };

/**
 * Where drafting one lesson stands between model calls. Each `advanceLessonActivitiesDraft` makes
 * at most one, so a workflow step runs one advance, and `costUsd` adds up what the calls cost.
 */
export type LessonActivitiesDraftState = { costUsd: number } & (
  | { stage: "start"; lessonId: string; kind?: LessonDraftKind }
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
  | ({ stage: "reviewPublished"; skipReason: string } & Source)
  | LanguageDraftState
  | LanguageTipDraftState
  | {
      stage: "done";
      lessonId: string;
      key: string | null;
      kind?: LessonDraftKind;
      outcome: LessonActivitiesDraft;
    }
);

export type FinishedLessonActivitiesDraft = Extract<LessonActivitiesDraftState, { stage: "done" }>;

async function findSkipReason(lessonId: string, lesson: StoredLesson | undefined) {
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

type Path = { key: string; path: "lesson" | "language" | "tip" } | { skip: string };

/**
 * What the draft would be made from, or why the lesson can't get one. `key` fingerprints it: a
 * language lesson's words and sentences count, since its writer reads them.
 */
async function readPath(lessonId: string, kind?: LessonDraftKind): Promise<Path> {
  if (kind === "tip") {
    return prepareLanguageTipDraft(lessonId);
  }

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
    return { skip: "Has no lesson plan." };
  }

  if (inputs.spec.screens.length !== lesson.steps.length) {
    return { skip: "Its screens no longer follow its plan one to one." };
  }

  return { key: base, path: "lesson" };
}

/** The key a draft of the lesson would be saved under now, or null when it can't get one. */
async function readLessonActivitiesKey(
  lessonId: string,
  kind?: LessonDraftKind,
): Promise<string | null> {
  const path = await readPath(lessonId, kind);
  return "key" in path ? path.key : null;
}

/**
 * The fingerprint a draft of the lesson would carry now, without the checks drafting it needs: a
 * draft whose fingerprint differs was made from content that changed since.
 */
export async function readLessonActivitiesSource(
  lessonId: string,
  kind?: LessonDraftKind,
): Promise<string | null> {
  if (kind === "tip") {
    return readLessonActivitiesKey(lessonId, kind);
  }

  const lesson = await db.query.lessons.findFirst({
    columns: { targetLanguage: true },
    where: { id: lessonId },
    with: {
      steps: { columns: { version: true }, limit: 1, orderBy: { id: "asc" }, where: CURRENT_STEPS },
    },
  });

  const base = lesson
    ? await readLessonRepairBase({ lessonId, version: lesson.steps[0]?.version ?? 1 })
    : null;

  if (!lesson || !base) {
    return null;
  }

  return lesson.targetLanguage ? readLanguageDraftKey({ base, lessonId }) : base;
}

function isSavedDraft(stored: unknown): stored is LessonActivitiesDraft {
  return typeof stored === "object" && stored !== null && "status" in stored;
}

async function start(
  lessonId: string,
  kind?: LessonDraftKind,
): Promise<LessonActivitiesDraftState> {
  const path = await readPath(lessonId, kind);

  if ("skip" in path) {
    return done({ costUsd: 0, key: null, lessonId, outcome: skipped(lessonId, path.skip) });
  }

  const saved = await db.query.lessonActivityDrafts.findFirst({
    columns: { draft: true },
    where: { base: path.key, lessonId },
  });

  const draft = saved?.draft;

  // A tip, conversation or table the writer got wrong or the check flagged is kept only for the
  // job's report: another draft may pass.
  const draftAgain =
    isSavedDraft(draft) &&
    ((path.path === "tip" && draft.status === "skipped") ||
      (path.path === "language" && draftsLanguageAgain(draft)));

  if (isSavedDraft(draft) && !draftAgain) {
    if (
      path.path === "lesson" &&
      draft.status === "skipped" &&
      draft.findings === undefined &&
      draft.reason.includes(ACTIVITY_REJECTION_PREFIX)
    ) {
      return {
        costUsd: 0,
        key: path.key,
        lessonId,
        skipReason: draft.reason,
        stage: "reviewPublished",
      };
    }

    return done({ costUsd: 0, key: path.key, kind, lessonId, outcome: draft });
  }

  if (path.path === "tip") {
    return { costUsd: 0, key: path.key, kind: "tip", lessonId, stage: "tipWrite" };
  }

  const stage = path.path === "language" ? "languageWrite" : "plan";
  return { costUsd: 0, key: path.key, lessonId, stage };
}

/**
 * For a Library lesson written before lessons practised a skill by doing it: the planner picks which
 * of its practice screens become the activity built for the skill, the writer writes only those (once
 * more those whose content or programs fail), and the lesson check reviews the result. A language
 * lesson gets the conversation and pattern table it lacks instead, and a new conversation in place of the
 * one it has. Each call takes one stage and makes at most one model call, so a workflow step runs
 * each. A lesson drafted before, unchanged since, replays its draft. Nothing changes in the lesson:
 * a staff person proposes the fix and another approves it.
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
      return start(state.lessonId, state.kind);
    case "plan":
      return planStage(state, analytics);
    case "write":
      return writeStage(state, analytics);
    case "check":
      return checkStage(state, analytics);
    case "review":
      return reviewStage(state, analytics);
    case "reviewPublished":
      return reviewPublishedStage(state, analytics);
    case "languageWrite":
      return writeLanguageDraft({ analytics, state });
    case "languageCheck":
      return checkLanguageDraft({ analytics, state });
    case "tipWrite":
      return writeLanguageTipDraft({ analytics, state });
    case "tipCheck":
      return checkLanguageTipDraft({ analytics, state });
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

  if ((await readLessonActivitiesKey(lessonId, state.kind)) !== key) {
    return skipped(lessonId, "It changed while it was drafted. Draft it again.");
  }

  await db
    .insert(tables.lessonActivityDrafts)
    .values({ base: key, draft: outcome, lessonId })
    .onConflictDoUpdate({
      set: { draft: outcome },
      target: [tables.lessonActivityDrafts.lessonId, tables.lessonActivityDrafts.base],
    });

  return outcome;
}
