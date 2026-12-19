import "server-only";
import { type LibraryVisibility, prisma } from "@zoonk/db";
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
import {
  inLearnerScript,
  inSessionReadingScript,
} from "../language/reading-script/_utils/learner-script";
import { getReaderScriptView } from "../language/reading-script/_utils/reader-script";
import { type ReaderScriptView } from "../language/reading-script/reading-script-contract";
import { readActiveGoal } from "../learner/facts/learning-profile";
import {
  readLastLessonFinish,
  readLessonProgressRuns,
} from "../learner/facts/lesson-progress-runs";
import { readReadingScripts } from "../learner/facts/reading-scripts";
import { appliedFigures } from "../lesson-questions/figures/applied-figures";
import { canViewLibraryRow } from "../library/_utils/library-visibility";
import { CURRENT_STEPS, stepsForVersion } from "../library/lessons/lesson-versions";
import { getSession } from "../users/get-session";
import { withLessonMarks } from "./_utils/lesson-marks";
import { playableStepInclude } from "./_utils/lesson-rows";
import { loadPlayableSteps } from "./_utils/load-playable-steps";
import { showLessonSteps } from "./_utils/shown-step-options";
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
  access: { ownerId: string | null; visibility: LibraryVisibility };
  result: SharedPlayableLessonResult;
  targetLanguage: string | null;
};

function findPlayableLessonRow({ lessonId, opened }: { lessonId: string; opened: number | null }) {
  return prisma.lesson.findUnique({
    include: {
      homeChapter: { select: { id: true, title: true } },
      skills: {
        include: { skill: { select: { id: true, name: true } } },
        orderBy: { createdAt: "asc" },
      },
      steps: {
        include: playableStepInclude,
        orderBy: { position: "asc" },
        where:
          opened === null
            ? CURRENT_STEPS
            : { lesson: { steps: { some: CURRENT_STEPS } }, ...stepsForVersion(opened) },
      },
    },
    omit: { spec: true },
    where: { id: lessonId },
  });
}

type PlayableLessonRow = NonNullable<Awaited<ReturnType<typeof findPlayableLessonRow>>>;

async function toLoadedPlayableLesson(lesson: PlayableLessonRow): Promise<LoadedPlayableLesson> {
  const access = { ownerId: lesson.ownerId, visibility: lesson.visibility };

  const outline = {
    description: lesson.description,
    id: lesson.id,
    language: lesson.language,
    title: lesson.title,
  };

  const playable = await loadPlayableSteps({ lesson, rows: lesson.steps });

  if (lesson.contentStatus !== "completed" || playable.length === 0) {
    return {
      access,
      result: { lesson: outline, status: "notGenerated" },
      targetLanguage: lesson.targetLanguage,
    };
  }

  const endsOnItsOwn = playable.some((step) => step.kind === "summary");

  const { steps, summary } = await withLessonMarks({
    rows: lesson.steps,
    steps: playable,
    summary: endsOnItsOwn ? null : lesson.summary,
    targetLanguage: lesson.targetLanguage,
  });

  return {
    access,
    result: {
      lesson: {
        ...outline,
        canDo: lesson.canDo,
        chapter: lesson.homeChapter,
        level: lesson.level,
        skills: lesson.skills.map((item) => item.skill),
        steps,
        summary,
        targetLanguage: lesson.targetLanguage,
      },
      status: "ready",
    },
    targetLanguage: lesson.targetLanguage,
  };
}

async function getCachedPlayableLesson({
  lessonId,
  opened,
}: {
  lessonId: string;
  opened: number | null;
  version: string;
}): Promise<LoadedPlayableLesson | null> {
  "use cache";
  cacheTag(getLibraryLessonCacheTag(lessonId));

  const lesson = await findPlayableLessonRow({ lessonId, opened });

  if (!lesson) {
    return null;
  }

  cacheTag(
    ...lesson.steps.flatMap((step) =>
      step.mediaAssetId ? [getMediaAssetCacheTag(step.mediaAssetId)] : [],
    ),
  );

  return toLoadedPlayableLesson(lesson);
}

async function findLessonVersion({
  lessonId,
  opened,
}: {
  lessonId: string;
  opened: number | null;
}): Promise<string | null> {
  const [lesson, steps] = await Promise.all([
    prisma.lesson.findUnique({ select: { updatedAt: true }, where: { id: lessonId } }),
    prisma.step.aggregate({
      _max: { updatedAt: true },
      where: { lessonId, ...stepsForVersion(opened) },
    }),
  ]);

  return lesson ? `${lesson.updatedAt.getTime()}:${steps._max.updatedAt?.getTime() ?? 0}` : null;
}

/** Each app has separate caches, so fresh version keys must detect publication changes made elsewhere. */
async function getSharedPlayableLesson({
  lessonId,
  opened = null,
}: {
  lessonId: string;
  opened?: number | null;
}): Promise<LoadedPlayableLesson | null> {
  const version = await findLessonVersion({ lessonId, opened });
  return version ? getCachedPlayableLesson({ lessonId, opened, version }) : null;
}

function toOutline(lesson: PlayableLibraryLesson): LessonOutline {
  const { description, id, language, title } = lesson;
  return { description, id, language, title };
}

/** Returns no screens; null means absent or inaccessible to the viewer. */
export async function getLibraryLessonOutline({
  lessonId,
}: {
  lessonId: string;
}): Promise<LessonOutline | null> {
  "use cache: private";

  if (!isUuid(lessonId)) {
    return null;
  }

  const cached = await getSharedPlayableLesson({ lessonId: lessonId.toLowerCase() });

  if (!cached || !(await canViewLibraryRow(cached.access))) {
    return null;
  }

  const outline =
    cached.result.status === "ready" ? toOutline(cached.result.lesson) : cached.result.lesson;

  return inSessionReadingScript(outline, cached.targetLanguage);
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
    activeGoal: await readActiveGoal(userId),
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

  const session = await getSession();
  const id = lessonId.toLowerCase();
  const progress = session ? await readLessonProgressRuns(session.user.id, id) : null;
  const cached = await getSharedPlayableLesson({ lessonId: id, opened: progress?.version });

  if (!cached || !(await canViewLibraryRow(cached.access))) {
    return null;
  }

  if (cached.result.status !== "ready") {
    return session
      ? inLearnerScript(cached.result, { language: cached.targetLanguage, userId: session.user.id })
      : cached.result;
  }

  if (!session) {
    return { lesson: toOutline(cached.result.lesson), status: "sessionRequired" };
  }

  const userId = session.user.id;

  const lesson = cached.result.lesson;

  cacheTag(getLearningProfileCacheTag(userId));

  const [figures, skippedActivities, finishedAt, scripts] = await Promise.all([
    appliedFigures({ stepIds: lesson.steps.map((step) => step.id), userId }),
    loadLessonSkippedActivities({ lesson: cached.result.lesson, userId }),
    readLastLessonFinish(userId, cached.result.lesson.id),
    readReadingScripts(userId),
  ]);

  const steps = filterSkippedSteps({ activities: skippedActivities ?? [], steps: lesson.steps });

  const reader = getReaderScriptView({
    language: lesson.targetLanguage,
    scripts,
    userLanguage: lesson.language,
  });

  const shown = {
    ...lesson,
    steps: showLessonSteps({
      finishedAt,
      lesson: { ...lesson, visibility: cached.access.visibility },
      steps,
      userId,
    }),
  };

  return {
    lesson: {
      ...inReaderScript(shown, { language: lesson.targetLanguage, script: reader.readingScript }),
      ...reader,
      ...(figures.length > 0 && { appliedFigures: figures }),
    },
    status: "ready",
  };
}
