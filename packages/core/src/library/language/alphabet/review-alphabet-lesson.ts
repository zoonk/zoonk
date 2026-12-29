import "server-only";
import { isDeepStrictEqual } from "node:util";
import {
  type FixAlphabetLessonParams,
  type PublishedAlphabetLesson,
  fixAlphabetLesson,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { db } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../../cache/tags";
import { type LibraryProvenance } from "../../_utils/library-rows";
import { readLessonRepairBase } from "../../lessons/_utils/lesson-repair-base";
import { CURRENT_STEPS, lockCurrentLessonVersion } from "../../lessons/lesson-versions";
import { BACKGROUND_TIER } from "../../quality/_utils/published-versions";
import { recordLessonQualityDecision } from "../../quality/lesson-quality-decision";
import { parseStepContent } from "../../steps/contract/step-contract";
import { toAlphabetLessonCheck } from "./alphabet-lesson-check";
import { buildAlphabetLessonSteps } from "./alphabet-lesson-steps";
import { checkAlphabetFix } from "./alphabet-lesson-validator";
import { saveAlphabetVersion } from "./save-alphabet-version";
import { listAlphabetClips } from "./write-alphabet-lesson";

type Analytics = Parameters<typeof checkLessonQuality>[0]["analytics"];

type ReviewContext = {
  analytics?: Analytics;
  lessonId: string;
  version: number;
  workflowRunId: string;
};

type Problems = FixAlphabetLessonParams["problems"];

/** `repairBase` fingerprints the content the review read; a staff fix approved in place changes it. */
export type AlphabetReview = { problems: Problems; repairBase: string };

export type AlphabetFix =
  | { status: "replaced" | "unfixed" }
  | {
      clips: string[];
      lesson: PublishedAlphabetLesson;
      provenance: LibraryProvenance;
      status: "fixed";
      targetLanguage: string;
    };

class AlphabetFixLostError extends Error {
  override name = "AlphabetFixLostError";
}

/** Reads the fingerprint before the content, so a fix landing between them reads as a change. */
async function loadPublishedAlphabetLesson({
  lessonId,
  version,
}: {
  lessonId: string;
  version: number;
}) {
  const repairBase = await readLessonRepairBase({ lessonId, version });

  if (!repairBase) {
    return null;
  }

  const lesson = await db.query.lessons.findFirst({
    columns: {
      canDo: true,
      description: true,
      language: true,
      model: true,
      runId: true,
      targetLanguage: true,
      title: true,
    },
    where: { contentStatus: "completed", id: lessonId },
    with: {
      steps: {
        columns: {
          content: true,
          generatedAt: true,
          kind: true,
          model: true,
          promptVersion: true,
          runId: true,
          version: true,
        },
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
      },
    },
  });

  const [first] = lesson?.steps ?? [];

  if (!lesson?.targetLanguage || first?.version !== version) {
    return null;
  }

  const contentOf = <Kind extends "alphabet" | "explanation" | "multipleChoice" | "summary">(
    kind: Kind,
  ) =>
    lesson.steps.flatMap((step) =>
      step.kind === kind ? [parseStepContent(kind, step.content)] : [],
    );

  const letters = contentOf("alphabet");

  const content: PublishedAlphabetLesson = {
    canDo: lesson.canDo ?? "",
    description: lesson.description,
    intro: contentOf("explanation").map(({ text, title }) => ({ text, title: title ?? "" })),
    letters: letters.map(({ audioText, forms, pronunciation, readingAid, symbol }) => ({
      audioText,
      forms,
      pronunciation,
      readingAid,
      symbol,
    })),
    summary: contentOf("summary").flatMap(({ ideas }) => ideas.map((idea) => idea.text)),
    title: lesson.title,
  };

  return {
    audioUrls: new Map(letters.map((letter) => [letter.audioText, letter.audioUrl])),
    content,
    learnerLanguage: lesson.language,
    reading: contentOf("multipleChoice"),
    repairBase,
    steps: lesson.steps,
    targetLanguage: lesson.targetLanguage,
    writerModel: lesson.model,
    writerRunId: lesson.runId,
  };
}

function toTaskAnalytics({ analytics, workflowRunId }: ReviewContext): Analytics {
  return { ...analytics, contentScope: "shared", traceId: workflowRunId };
}

/** Internal workflow bridge: null when `version` is no longer the published version. */
export async function reviewAlphabetLesson(
  context: ReviewContext & { lesson?: PublishedAlphabetLesson },
): Promise<AlphabetReview | null> {
  const published = await loadPublishedAlphabetLesson(context);

  if (!published) {
    return null;
  }

  const { data, provenance } = await checkLessonQuality({
    ...toAlphabetLessonCheck({
      learnerLanguage: published.learnerLanguage,
      lesson: context.lesson ?? published.content,
      targetLanguage: published.targetLanguage,
    }),
    analytics: toTaskAnalytics(context),
    serviceTier: BACKGROUND_TIER,
    writerModel: published.writerModel,
  });

  const problems = data.issues.map((issue) => ({
    problem: `${issue.problem} Fix: ${issue.fix}`,
    screen: issue.screen,
    source: "review" as const,
  }));

  if (!context.lesson) {
    await recordLessonQualityDecision({
      blocking: problems,
      lessonId: context.lessonId,
      phase: "firstReview",
      reviewerRunId: provenance.runId,
      writerRunId: published.writerRunId,
    });
  }

  return { problems, repairBase: published.repairBase };
}

/**
 * Internal workflow bridge: rewrites only the parts `problems` name in `version`. A fix that leaves
 * one of them as it was or fails the lesson's checks is `unfixed`.
 */
export async function writeAlphabetFix({
  problems,
  repairBase,
  ...context
}: ReviewContext & AlphabetReview): Promise<AlphabetFix> {
  const published = await loadPublishedAlphabetLesson(context);

  if (published?.repairBase !== repairBase) {
    return { status: "replaced" };
  }

  const { targetLanguage } = published;

  const { data, provenance } = await fixAlphabetLesson({
    analytics: toTaskAnalytics(context),
    learnerLanguage: published.learnerLanguage,
    lesson: published.content,
    problems,
    serviceTier: BACKGROUND_TIER,
    targetLanguage,
  });

  const checks = checkAlphabetFix({
    fixed: data,
    lesson: published.content,
    problems,
    targetLanguage,
  });

  if (checks.some((check) => !check.passed)) {
    return { status: "unfixed" };
  }

  return {
    clips: listAlphabetClips({
      letters: data.letters,
      targetLanguage,
      voiced: published.audioUrls,
    }),
    lesson: data,
    provenance,
    status: "fixed",
    targetLanguage,
  };
}

/** Internal workflow bridge: null when `replaces` was replaced or changed in place since `repairBase`. */
export async function publishAlphabetFix({
  audioUrls: voiced,
  lesson,
  lessonId,
  provenance,
  repairBase,
  replaces,
}: {
  audioUrls: Readonly<Record<string, string>>;
  lesson: PublishedAlphabetLesson;
  lessonId: string;
  provenance: LibraryProvenance;
  repairBase: string;
  replaces: number;
}): Promise<number | null> {
  const published = await loadPublishedAlphabetLesson({ lessonId, version: replaces });

  if (!published) {
    return null;
  }

  const audioUrls = new Map([
    ...[...published.audioUrls].flatMap(([text, url]) => (url ? [[text, url] as const] : [])),
    ...Object.entries(voiced),
  ]);

  const { reading } = published;

  const steps = buildAlphabetLessonSteps({ audioUrls, content: lesson, reading }).map(
    (step, position) => {
      const previous = published.steps[position];

      const kept =
        previous?.kind === step.kind && isDeepStrictEqual(previous.content, step.content);

      return { ...step, provenance: kept ? previous : provenance };
    },
  );

  const { data: version, error } = await safeAsync(() =>
    db.transaction(async (tx) => {
      if (
        (await lockCurrentLessonVersion(tx, lessonId)) !== replaces ||
        (await readLessonRepairBase({ lessonId, version: replaces }, tx)) !== repairBase
      ) {
        throw new AlphabetFixLostError();
      }

      return saveAlphabetVersion(tx, { lesson, lessonId, steps });
    }),
  );

  if (error instanceof AlphabetFixLostError) {
    return null;
  }

  if (error) {
    throw error;
  }

  revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  return version;
}
