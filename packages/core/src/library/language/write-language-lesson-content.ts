import "server-only";
import { type ServedSpeed, type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type LanguageLessonContent,
  generateLanguageLesson,
} from "@zoonk/ai/tasks/language/language-lesson";
import { findLessonTextProblems } from "@zoonk/ai/tasks/language/learner-text";
import { db, foundRow } from "@zoonk/db";
import { isSameLanguage } from "@zoonk/utils/languages";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import {
  listVoicedBankWords,
  normalizeWordKey,
} from "../../player/contracts/build-word-bank-options";
import { type LibraryProvenance } from "../_utils/library-rows";
import { finishLibraryGeneration } from "../claims/generation-claim";
import { recordLessonQualityDecision } from "../quality/lesson-quality-decision";
import { cleanLanguageLesson } from "./_utils/clean-language-lesson";
import {
  buildLanguageActivities,
  listDroppedLanguageActivities,
} from "./_utils/language-lesson-activities";
import {
  type LanguageLessonInputs,
  loadLanguageLessonInputs,
} from "./_utils/language-lesson-inputs";
import { buildLanguageLessonSteps, listLessonSentences } from "./_utils/language-lesson-steps";
import { saveLanguageLesson } from "./_utils/save-language-lesson";
import {
  type SharedVocabulary,
  saveBankWords,
  saveSharedVocabulary,
} from "./_utils/shared-vocabulary";
import { type SilentRow, listLessonSilentAudio } from "./silent-audio";

type Analytics = Parameters<typeof generateLanguageLesson>[0]["analytics"];

const MIN_SENTENCES = 2;

export type LanguageLessonDraft = {
  inputs: LanguageLessonInputs;
  lesson: LanguageLessonContent;
  provenance: LibraryProvenance;
};

type WriteLanguageLessonResult =
  | { status: "notClaimed" }
  | { status: "notLanguageLesson" }
  | { status: "heldBack" }
  | { draft: LanguageLessonDraft; status: "drafted" };

async function getSharedOrganization() {
  return db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }).then(foundRow);
}

function withSharedIds({
  content,
  shared,
}: {
  content: LanguageLessonContent;
  shared: SharedVocabulary;
}) {
  const words = content.words.flatMap((word) => {
    const id = shared.wordIdsByText.get(word.word);
    return id ? [{ id, word }] : [];
  });

  const sentences = content.sentences.flatMap((sentence) => {
    const id = shared.sentenceIdsByText.get(sentence.sentence);
    return id ? [{ id, sentence }] : [];
  });

  return {
    content: {
      ...content,
      sentences: sentences.map((item) => item.sentence),
      words: words.map((item) => item.word),
    },
    sentenceIds: sentences.map((item) => item.id),
    sentencesById: new Map(sentences.map((item) => [item.id, item.sentence])),
    wordIds: words.map((item) => item.id),
  };
}

function checkWrittenLanguageLesson({
  content,
  inputs,
}: {
  content: LanguageLessonContent;
  inputs: Pick<LanguageLessonInputs, "learnerLanguage" | "targetLanguage" | "knownReadings"> & {
    writerInput: Pick<LanguageLessonInputs["writerInput"], "knownWords">;
  };
}) {
  const cleaned = cleanLanguageLesson({
    content,
    knownReadings: inputs.knownReadings,
    knownWords: inputs.writerInput.knownWords ?? [],
    sameLanguage: isSameLanguage(inputs),
    targetLanguage: inputs.targetLanguage,
  });

  const usable =
    cleaned.words.length > 0 &&
    cleaned.sentences.length >= MIN_SENTENCES &&
    Boolean(cleaned.tip.title) &&
    cleaned.tip.steps.length > 0;

  // Optional screens have their own checks and can be left out without losing the lesson.
  const problems = findLessonTextProblems({ ...cleaned, conversation: null, patternTable: null });

  const blocking = problems.map((problem) => ({
    code: "unrenderedText",
    problem,
    screen: null,
    source: "code" as const,
  }));

  if (!usable) {
    blocking.push({
      code: "insufficientLanguageContent",
      problem: "The lesson could not supply a grammar tip and enough usable language exercises.",
      screen: null,
      source: "code",
    });
  }

  return { blocking, lesson: blocking.length === 0 ? cleaned : null };
}

export function cleanWrittenLanguageLesson(
  input: Parameters<typeof checkWrittenLanguageLesson>[0],
) {
  return checkWrittenLanguageLesson(input).lesson;
}

export type LanguageLessonRows = Omit<Parameters<typeof saveLanguageLesson>[0], "workflowRunId">;

/**
 * Saves the lesson's shared words and sentences and the tiles its screens show, and returns the
 * rows a version of the lesson saves and those still to voice.
 */
async function storeLanguageLesson({
  content,
  inputs,
  lessonId,
  provenance,
}: {
  content: LanguageLessonContent;
  inputs: LanguageLessonInputs;
  lessonId: string;
  provenance: LibraryProvenance;
}): Promise<{ rows: LanguageLessonRows; silent: SilentRow[] }> {
  const organization = await getSharedOrganization();

  const { conversation } = buildLanguageActivities({
    content,
    targetLanguage: inputs.targetLanguage,
  });

  const sentences = listLessonSentences(content, conversation);

  const shared = await saveSharedVocabulary({
    content: { ...content, sentences },
    learnerLanguage: inputs.learnerLanguage,
    organizationId: organization.id,
    provenance,
    targetLanguage: inputs.targetLanguage,
  });

  const stored = withSharedIds({ content: { ...content, sentences }, shared });

  const steps = buildLanguageLessonSteps({
    ...stored,
    content: {
      ...stored.content,
      sentences: stored.content.sentences.filter((sentence) =>
        content.sentences.includes(sentence),
      ),
    },
    learnerLanguage: inputs.learnerLanguage,
    targetLanguage: inputs.targetLanguage,
  });

  const toKey = (word: string) => normalizeWordKey({ language: inputs.targetLanguage, word });
  const lessonWordKeys = new Set([...shared.wordIdsByText.keys()].map((text) => toKey(text)));

  const bankWordIds = await saveBankWords({
    organizationId: organization.id,
    provenance,
    targetLanguage: inputs.targetLanguage,
    texts: listVoicedBankWords({ sentences: stored.sentencesById, steps }).filter(
      (word) => !lessonWordKeys.has(toKey(word)),
    ),
  });

  const silent = await listLessonSilentAudio({
    sentenceIds: stored.sentenceIds,
    targetLanguage: inputs.targetLanguage,
    wordIds: [...shared.wordIdsByText.values(), ...bankWordIds.values()],
  });

  return {
    rows: {
      content: stored.content,
      lessonId,
      provenance,
      sentenceIds: stored.sentenceIds,
      skillId: inputs.skillId,
      steps,
      wordIds: stored.wordIds,
    },
    silent,
  };
}

/** Internal workflow bridge: the caller must hold the lesson's content claim. */
export async function writeLanguageLessonDraft({
  analytics,
  lessonId,
  serviceTier,
  speed,
  workflowRunId,
}: {
  analytics?: Analytics;
  lessonId: string;
  serviceTier?: ServiceTier;
  speed?: ServedSpeed;
  workflowRunId: string;
}): Promise<WriteLanguageLessonResult> {
  const state = await loadLanguageLessonInputs({ lessonId, workflowRunId });

  if (state.status !== "ready") {
    return state;
  }

  const { inputs } = state;

  const written = await generateLanguageLesson({
    ...inputs.writerInput,
    analytics: { contentScope: "shared", traceId: workflowRunId, ...analytics },
    serviceTier,
    speed,
  });

  const { blocking, lesson } = checkWrittenLanguageLesson({ content: written.data, inputs });

  const dropped = lesson
    ? listDroppedLanguageActivities({ content: lesson, targetLanguage: inputs.targetLanguage })
    : [];

  await recordLessonQualityDecision({
    blocking,
    lessonId,
    minor: dropped.map((problem) => ({
      code: "droppedActivity",
      problem,
      screen: null,
      source: "code" as const,
    })),
    phase: "codeCheck",
    writerRunId: written.provenance.runId,
  });

  if (!lesson) {
    await finishLibraryGeneration({
      id: lessonId,
      status: "failed",
      target: "lessonContent",
      workflowRunId,
    });

    return { status: "heldBack" };
  }

  return { draft: { inputs, lesson, provenance: written.provenance }, status: "drafted" };
}

/**
 * Internal workflow bridge, before the lesson's audio is voiced: saves its shared words and
 * sentences once, so the version saved after the audio reads the same rows.
 */
export function storeLanguageLessonDraft({
  draft,
  lessonId,
}: {
  draft: LanguageLessonDraft;
  lessonId: string;
}): Promise<{ rows: LanguageLessonRows; silent: SilentRow[] }> {
  return storeLanguageLesson({
    content: draft.lesson,
    inputs: draft.inputs,
    lessonId,
    provenance: draft.provenance,
  });
}

/** Internal workflow bridge: false when `workflowRunId` no longer holds the lesson's content claim. */
export function publishLanguageLessonRows({
  rows,
  workflowRunId,
}: {
  rows: LanguageLessonRows;
  workflowRunId: string;
}): Promise<boolean> {
  return saveLanguageLesson({ ...rows, workflowRunId });
}
