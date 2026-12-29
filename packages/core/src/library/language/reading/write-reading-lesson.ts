import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type PublishedAlphabetLesson,
  type ReadingWord,
  generateAlphabetLesson,
} from "@zoonk/ai/tasks/language/alphabet-lesson";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { discardClipCandidates } from "../../../audio/voice-clip";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../../cache/tags";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { getLessonOutlineCacheTags } from "../../chapters/chapter-cache-tags";
import { finishLibraryGeneration } from "../../claims/generation-claim";
import { recordLessonQualityDecision } from "../../quality/lesson-quality-decision";
import { type MultipleChoiceStepContent } from "../../steps/contract/language-exercises";
import { loadReadingLessonInputs } from "./reading-lesson-inputs";
import { buildReadingLessonSteps } from "./reading-lesson-steps";
import { buildReadingWordChecks } from "./reading-word-checks";
import { saveReadingVersion } from "./save-reading-version";

type Analytics = Parameters<typeof generateAlphabetLesson>[0]["analytics"];

export type WrittenReadingLesson = {
  clips: string[];
  lesson: PublishedAlphabetLesson;
  provenance: LibraryProvenance;
  reading: MultipleChoiceStepContent[];
  targetLanguage: string;
  words: readonly ReadingWord[];
};

export type WriteReadingLessonResult =
  | { status: "heldBack" | "notClaimed" }
  | (WrittenReadingLesson & { status: "written" });

/** The audio texts still to voice, or none when no voice speaks the language. */
export function listReadingClips({
  letters,
  targetLanguage,
  voiced = new Set(),
}: {
  letters: readonly { audioText: string }[];
  targetLanguage: string;
  voiced?: Pick<ReadonlySet<string>, "has">;
}): string[] {
  if (!isTTSSupportedLanguage(targetLanguage)) {
    return [];
  }

  const texts = new Set(letters.map((letter) => letter.audioText.trim()));
  return [...texts].filter((text) => text && !voiced.has(text));
}

/** A lost save result can belong to a committed version, including one already retired. */
export async function discardUnsavedReadingClips({
  lessonId,
  urls,
}: {
  lessonId: string;
  urls: readonly string[];
}): Promise<void> {
  const cards = await db.query.steps.findMany({
    columns: { content: true },
    where: { kind: "alphabet", lessonId },
  });

  const saved = new Set(
    cards.map(({ content }) => (isJsonObject(content) ? content.audioUrl : null)),
  );

  await discardClipCandidates({ urls: urls.filter((url) => !saved.has(url)) });
}

class ReadingClaimLostError extends Error {
  override name = "ReadingClaimLostError";
}

/**
 * Internal, for a workflow step: saves the written lesson and returns its version, for its review.
 * Null when the run no longer holds the lesson's claim.
 */
export async function saveReadingLesson({
  audioUrls,
  lesson,
  lessonId,
  provenance,
  reading,
  workflowRunId,
}: Pick<WrittenReadingLesson, "lesson" | "provenance" | "reading"> & {
  audioUrls: Readonly<Record<string, string>>;
  lessonId: string;
  workflowRunId: string;
}): Promise<number | null> {
  const claim = {
    contentRunId: workflowRunId,
    contentStatus: "running",
    id: lessonId,
  } satisfies Filter<"lessons">;

  const steps = buildReadingLessonSteps({
    audioUrls: new Map(Object.entries(audioUrls)),
    content: lesson,
    reading,
  });

  const { data: version, error } = await safeAsync(() =>
    db.transaction(async (tx) => {
      const claimed = await tx
        .update(tables.lessons)
        .set({ contentStatus: "completed", setAsideAt: null, ...toProvenanceData(provenance) })
        .where(matching.lessons(claim));

      if (!claimed.rowCount) {
        throw new ReadingClaimLostError();
      }

      return saveReadingVersion(tx, {
        lesson,
        lessonId,
        steps: steps.map((step) => ({ ...step, provenance })),
      });
    }),
  );

  if (error instanceof ReadingClaimLostError) {
    return null;
  }

  if (error) {
    throw error;
  }

  const outlineTags = await getLessonOutlineCacheTags(lessonId);
  revalidateCourseContent([getLibraryLessonCacheTag(lessonId), ...outlineTags]);
  return version;
}

/** Internal, for a workflow step: frees the run's claim so another run writes it. */
export async function failReadingLesson({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<void> {
  await finishLibraryGeneration({
    id: lessonId,
    status: "failed",
    target: "lessonContent",
    workflowRunId,
  });
}

/**
 * A card for a sign the lesson doesn't teach is left out, and one it should teach is never missing.
 */
function matchSigns({
  lesson,
  signs,
}: {
  lesson: PublishedAlphabetLesson;
  signs: readonly string[];
}): { lesson: PublishedAlphabetLesson; missing: string[] } {
  const bySymbol = new Map(
    lesson.letters.map((letter) => [letter.symbol.trim().normalize("NFC"), letter]),
  );

  return {
    lesson: {
      ...lesson,
      letters: signs.flatMap((symbol) => {
        const letter = bySymbol.get(symbol.normalize("NFC"));
        return letter ? [{ ...letter, symbol }] : [];
      }),
    },
    missing: signs.filter((symbol) => !bySymbol.has(symbol.normalize("NFC"))),
  };
}

/**
 * Internal workflow bridge: writes the reading lesson whose content claim `workflowRunId` holds,
 * from its chapter's words and the signs code picked. The run keeps the claim until it publishes
 * the lesson or fails it.
 */
export async function writeReadingLesson({
  analytics,
  lessonId,
  serviceTier,
  workflowRunId,
}: {
  analytics?: Analytics;
  lessonId: string;
  serviceTier?: ServiceTier;
  workflowRunId: string;
}): Promise<WriteReadingLessonResult> {
  const inputs = await loadReadingLessonInputs({ lessonId, workflowRunId });

  if (!inputs) {
    return { status: "notClaimed" };
  }

  const { learnerLanguage, targetLanguage, writerInput } = inputs;

  const { data, provenance } = await generateAlphabetLesson({
    ...writerInput,
    analytics: { contentScope: "shared", traceId: workflowRunId, ...analytics },
    learnerLanguage,
    serviceTier,
    targetLanguage,
  });

  const { lesson, missing } = matchSigns({ lesson: data, signs: writerInput.signs });

  await recordLessonQualityDecision({
    blocking: missing.map((symbol) => ({
      code: "missingSign",
      problem: `The lesson has no card for “${symbol}”.`,
      screen: null,
      source: "code" as const,
    })),
    lessonId,
    phase: "codeCheck",
    writerRunId: provenance.runId,
  });

  if (missing.length > 0) {
    await failReadingLesson({ lessonId, workflowRunId });
    return { status: "heldBack" };
  }

  return {
    clips: listReadingClips({ letters: lesson.letters, targetLanguage }),
    lesson,
    provenance,
    reading: buildReadingWordChecks(writerInput),
    status: "written",
    targetLanguage,
    words: writerInput.words,
  };
}
