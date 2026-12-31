import "server-only";
import { type LibraryVisibility, db, matching, max, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import {
  getLearningProfileCacheTag,
  getLibraryLessonCacheTag,
  getMediaAssetCacheTag,
} from "../cache/tags";
import { filterSkippedSteps } from "../language/activities/language-activities";
import { loadSkippedActivities } from "../language/activities/skipped-activities";
import { inReaderScript } from "../language/reading-script/_utils/in-reader-script";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { getReaderScriptView } from "../language/reading-script/_utils/reader-script";
import { inDefaultScript } from "../language/reading-script/in-default-script";
import { type ReaderScriptView } from "../language/reading-script/reading-script-contract";
import { withTaughtWordings } from "../language/words/taught-wordings";
import { toLearnerScope } from "../learner/_utils/learner-scope";
import { readAdmittedActiveGoal } from "../learner/facts/learning-profile";
import {
  readDeferredPractice,
  readLastLessonFinish,
  readOpenedLessonVersion,
} from "../learner/facts/lesson-progress-runs";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { appliedFigures } from "../lesson-questions/figures/applied-figures";
import { canViewLibraryRow } from "../library/_utils/library-visibility";
import { loadLessonDrawing, loadScreenIcons } from "../library/drawings/load-lesson-drawing";
import { stepsOfVersion } from "../library/lessons/lesson-versions";
import { toPrivateTo } from "../library/private-to";
import { getLearnerSession } from "../users/get-session";
import { withVoice } from "./_utils/heard-voice";
import { withLessonMarks } from "./_utils/lesson-marks";
import { playableStepInclude } from "./_utils/lesson-rows";
import { loadPlayableSteps } from "./_utils/load-playable-steps";
import { withOwnFileNames } from "./_utils/own-file-names";
import { lessonSeed, showLessonSteps } from "./_utils/shown-step-options";
import { isDeferrablePractice } from "./_utils/unchecked-answers";
import { type PlayableLibraryLesson } from "./playable-lesson";

type LessonOutline = Pick<PlayableLibraryLesson, "description" | "id" | "language" | "title">;

export type PlayableLibraryLessonResult =
  | { lesson: PlayableLibraryLesson & ReaderScriptView; status: "ready" }
  | { lesson: LessonOutline; status: "notGenerated" }
  /** A learner or guest session is required to receive screens. */
  | { lesson: LessonOutline; status: "sessionRequired" };

type SharedPlayableLessonResult =
  | Exclude<PlayableLibraryLessonResult, { status: "ready" }>
  | { lesson: PlayableLibraryLesson; status: "ready" };

type LoadedPlayableLesson = {
  access: {
    id: string;
    organizationId: string | null;
    ownerId: string | null;
    visibility: LibraryVisibility;
  };
  result: SharedPlayableLessonResult;
  targetLanguage: string | null;
  version: number | null;
};

function findPlayableLessonRow(lessonId: string, version: number | null) {
  return db.query.lessons
    .findFirst({
      columns: { spec: false },
      where: { id: lessonId },
      with: {
        homeChapter: { columns: { id: true, title: true } },
        skills: {
          orderBy: { createdAt: "asc" },
          with: { skill: { columns: { id: true, name: true } } },
        },
        steps: {
          ...playableStepInclude,
          orderBy: { position: "asc" },
          where: stepsOfVersion(version),
        },
      },
    })
    .then((row) => row ?? null);
}

type PlayableLessonRow = NonNullable<Awaited<ReturnType<typeof findPlayableLessonRow>>>;

/** A replaced version is served without the lesson map: its fix rewrote the map with its screens. */
async function toLoadedPlayableLesson(
  lesson: PlayableLessonRow,
  replaced: boolean,
): Promise<LoadedPlayableLesson> {
  const access = {
    id: lesson.id,
    organizationId: lesson.organizationId,
    ownerId: lesson.ownerId,
    visibility: lesson.visibility,
  };

  const outline = {
    description: lesson.description,
    id: lesson.id,
    language: lesson.language,
    title: lesson.title,
  };

  const playable = await withVoice({
    language: lesson.language,
    steps: await loadPlayableSteps({ lesson, rows: lesson.steps }),
    teamId: toPrivateTo(lesson).teamId,
  });

  const version = lesson.steps[0]?.version ?? null;

  if (lesson.contentStatus !== "completed" || playable.length === 0) {
    return {
      access,
      result: { lesson: outline, status: "notGenerated" },
      targetLanguage: lesson.targetLanguage,
      version,
    };
  }

  const endsOnItsOwn = playable.some((step) => step.kind === "summary");

  const [{ steps, summary }, drawing] = await Promise.all([
    withLessonMarks({
      rows: lesson.steps,
      steps: playable,
      summary: endsOnItsOwn || replaced ? null : lesson.summary,
      targetLanguage: lesson.targetLanguage,
    }),
    loadLessonDrawing(playable),
  ]);

  const icons = drawing ? null : await loadScreenIcons(playable);

  return {
    access,
    result: {
      lesson: {
        ...outline,
        canDo: lesson.canDo,
        chapter: lesson.homeChapter,
        ...(drawing && { drawing }),
        ...(icons && { icons }),
        level: lesson.level,
        skills: lesson.skills.map((item) => item.skill),
        steps,
        summary,
        targetLanguage: lesson.targetLanguage,
      },
      status: "ready",
    },
    targetLanguage: lesson.targetLanguage,
    version,
  };
}

async function getCachedPlayableLesson({
  lessonId,
  version,
}: {
  lessonId: string;
  saved: string;
  version: number | null;
}): Promise<LoadedPlayableLesson | null> {
  "use cache";
  cacheTag(getLibraryLessonCacheTag(lessonId));

  const lesson = await findPlayableLessonRow(lessonId, version);

  if (!lesson) {
    return null;
  }

  cacheTag(
    ...lesson.steps.flatMap((step) =>
      step.mediaAssetId ? [getMediaAssetCacheTag(step.mediaAssetId)] : [],
    ),
  );

  return toLoadedPlayableLesson(lesson, version !== null);
}

async function findLessonSave(lessonId: string, version: number | null): Promise<string | null> {
  const [lesson, [steps]] = await Promise.all([
    db.query.lessons.findFirst({ columns: { updatedAt: true }, where: { id: lessonId } }),
    db
      .select({ updatedAt: max(tables.steps.updatedAt) })
      .from(tables.steps)
      .where(matching.steps({ lessonId, ...stepsOfVersion(version) })),
  ]);

  return lesson ? `${lesson.updatedAt.getTime()}:${steps?.updatedAt?.getTime() ?? 0}` : null;
}

/**
 * Whoever asks, so a caller checks `access` itself. Each app has separate caches, so fresh save keys
 * must detect publication changes made elsewhere.
 */
export async function getLoadedPlayableLesson(
  lessonId: string,
  version: number | null = null,
): Promise<LoadedPlayableLesson | null> {
  const saved = await findLessonSave(lessonId, version);
  return saved ? getCachedPlayableLesson({ lessonId, saved, version }) : null;
}

/**
 * A background fix can replace a lesson's screens minutes after it opens. A learner already in it
 * keeps the version they started, so their place and answers still fit, while its screens are kept.
 */
async function readPlayedLesson({
  current,
  organizationId,
  userId,
}: {
  organizationId?: string;
  current: { lesson: PlayableLibraryLesson; version: number | null };
  userId: string;
}): Promise<PlayableLibraryLesson> {
  const opened = await readOpenedLessonVersion(userId, current.lesson.id, organizationId);

  if (opened === null || opened === current.version) {
    return current.lesson;
  }

  const played = await getLoadedPlayableLesson(current.lesson.id, opened);

  return played?.result.status === "ready" ? played.result.lesson : current.lesson;
}

function toOutline(lesson: PlayableLibraryLesson): LessonOutline {
  const { description, id, language, title } = lesson;
  return { description, id, language, title };
}

async function loadLessonSkippedActivities({
  lesson,
  userId,
}: {
  lesson: PlayableLibraryLesson;
  userId: string;
}) {
  if (!lesson.targetLanguage) {
    return [];
  }

  return loadSkippedActivities({
    activeGoal: await readAdmittedActiveGoal(userId),
    targetLanguage: lesson.targetLanguage,
    userId,
  });
}

/** Private lessons require ownership; screens require a learner or guest session. Visitors and unfinished lessons receive an outline. */
export async function getPlayableLibraryLesson({
  lessonId,
}: {
  lessonId: string;
}): Promise<PlayableLibraryLessonResult | null> {
  "use cache: private";

  if (!isUuid(lessonId)) {
    return null;
  }

  const [cached, session] = await Promise.all([
    getLoadedPlayableLesson(lessonId.toLowerCase()),
    getLearnerSession(),
  ]);

  if (!cached || !(await canViewLibraryRow(cached.access, "lesson"))) {
    return null;
  }

  if (cached.result.status !== "ready") {
    return session
      ? inLearnerScript(cached.result, { language: cached.targetLanguage, userId: session.user.id })
      : inDefaultScript(cached.result, cached.targetLanguage);
  }

  if (!session) {
    return {
      lesson: inDefaultScript(toOutline(cached.result.lesson), cached.targetLanguage),
      status: "sessionRequired",
    };
  }

  const learner = toLearnerScope(session);
  const { organizationId, userId } = learner;

  cacheTag(getLearningProfileCacheTag(userId));
  const current = cached.result.lesson;

  const [lesson, skippedActivities, finishedAt, scripts] = await Promise.all([
    readPlayedLesson({
      current: { lesson: current, version: cached.version },
      organizationId,
      userId,
    }),
    loadLessonSkippedActivities({ lesson: current, userId }),
    readLastLessonFinish(userId, current.id, organizationId),
    readReadingScripts(userId),
  ]);

  const [figures, steps] = await Promise.all([
    appliedFigures({
      learner,
      lessonId,
      stepIds: lesson.steps.filter((step) => step.kind === "explanation").map((step) => step.id),
    }),
    withTaughtWordings({
      languages: lesson,
      lessonIds: [lesson.id],
      steps: filterSkippedSteps({ activities: skippedActivities ?? [], steps: lesson.steps }),
      userId,
    }),
  ]);

  const reader = getReaderScriptView({
    language: lesson.targetLanguage,
    scripts,
    userLanguage: lesson.language,
  });

  const deferredPractice =
    finishedAt && steps.some((step) => isDeferrablePractice(step))
      ? await readDeferredPractice(userId, lesson.id, organizationId)
      : undefined;

  const shown = {
    ...(deferredPractice &&
      steps.some((step) => step.id === deferredPractice.stepId) && { deferredPractice }),
    ...lesson,
    steps: await withOwnFileNames({
      steps: showLessonSteps({
        lesson: { ...lesson, visibility: cached.access.visibility },
        seed: lessonSeed(userId, lesson.id, finishedAt),
        steps,
      }),
      userId,
    }),
  };

  return {
    lesson: {
      ...inReaderScript(shown, { language: lesson.targetLanguage, script: reader.readingScript }),
      ...reader,
      ...figures,
    },
    status: "ready",
  };
}
