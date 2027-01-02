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
import { listDroppedChats } from "./_utils/language-lesson-activities";
import {
  type LanguageLessonInputs,
  loadLanguageLessonInputs,
} from "./_utils/language-lesson-inputs";
import { buildLanguageLessonSteps, listLessonSentences } from "./_utils/language-lesson-steps";
import { listReadTiles } from "./_utils/line-readings";
import { withOneSpelling } from "./_utils/one-spelling";
import { withOneWording } from "./_utils/one-wording";
import { withWrongOptions } from "./_utils/pick-wrong-options";
import { readPhrase } from "./_utils/read-phrase";
import { saveLanguageLesson } from "./_utils/save-language-lesson";
import {
  type SharedVocabulary,
  saveBankWords,
  saveSharedVocabulary,
} from "./_utils/shared-vocabulary";
import { readTileRomanizations, readWordSounds } from "./_utils/tile-romanizations";
import { type SilentRow, listLessonSilentAudio } from "./silent-audio";

type Analytics = Parameters<typeof generateLanguageLesson>[0]["analytics"];

/**
 * On its own or in a chat: a first lesson's one line can be enough beside what its chat asks for.
 */
const MIN_LINES = 2;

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

/** What the lesson's code checks and the options code picks read of its inputs. */
export type WrittenLessonInputs = Pick<LanguageLessonInputs, "knownReadings" | "knownSpellings"> & {
  learnerLanguage: string;
  targetLanguage: string;
  writerInput: Pick<
    LanguageLessonInputs["writerInput"],
    | "chapterLines"
    | "chapterWording"
    | "chapterWords"
    | "chaptersBefore"
    | "firstLesson"
    | "knownWords"
    | "lastWords"
    | "level"
    | "scene"
    | "theirLines"
  >;
};

/** Where the lesson sits, for the rules of its stage. */
export function readLessonPlace({
  learnerLanguage,
  targetLanguage,
  writerInput,
}: Pick<WrittenLessonInputs, "learnerLanguage" | "targetLanguage" | "writerInput">) {
  return { ...writerInput, learnerLanguage, targetLanguage };
}

function cleanAndPick({
  content,
  inputs,
}: {
  content: LanguageLessonContent;
  inputs: WrittenLessonInputs;
}): LanguageLessonContent {
  const place = readLessonPlace(inputs);

  const cleaned = cleanLanguageLesson({
    content,
    knownReadings: inputs.knownReadings,
    knownWords: place.chapterWords ?? [],
    sameLanguage: isSameLanguage(inputs),
    targetLanguage: inputs.targetLanguage,
  });

  const worded = withOneWording({ content: cleaned, known: inputs.knownReadings, place });
  const spelled = withOneSpelling({ content: worded, known: inputs.knownSpellings, place });
  const picked = withWrongOptions({ content: spelled, place });
  return { ...picked, practice: picked.practice.filter((item) => item.distractors.length > 0) };
}

function checkWrittenLanguageLesson({
  content,
  inputs,
}: {
  content: LanguageLessonContent;
  inputs: WrittenLessonInputs;
}) {
  const cleaned = cleanAndPick({ content, inputs });

  // A scene teaches no word and no pattern.
  const teaches =
    inputs.writerInput.scene === true || (cleaned.words.length > 0 && Boolean(cleaned.tip?.title));

  const lines = listLessonSentences({ content: cleaned, targetLanguage: inputs.targetLanguage });

  const usable =
    teaches &&
    cleaned.sentences.length > 0 &&
    lines.length >= MIN_LINES &&
    cleaned.tip?.steps.length !== 0;

  // Optional screens have their own checks and can be left out without losing the lesson.
  const problems = findLessonTextProblems({
    ...cleaned,
    answer: null,
    conversation: null,
    patternTable: null,
    secondConversation: null,
  });

  // A word is also a wrong choice beside the others, so one tag would be reported for each.
  const blocking = [...new Set(problems)].map((problem) => ({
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
    ? listDroppedChats({ content: lesson, targetLanguage: inputs.targetLanguage })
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
 * sentences once, so the version saved after the audio reads the same rows, and returns those rows
 * and the ones still to voice.
 */
export async function storeLanguageLessonDraft({
  draft,
  lessonId,
}: {
  draft: LanguageLessonDraft;
  lessonId: string;
}): Promise<{ rows: LanguageLessonRows; silent: SilentRow[] }> {
  const { inputs, lesson: content, provenance } = draft;
  const organization = await getSharedOrganization();

  const sentences = listLessonSentences({ content, targetLanguage: inputs.targetLanguage });

  // A wrong tile can come from a line of an earlier lesson, which its own lines don't sound out.
  const earlier = (inputs.writerInput.chapterWording ?? []).map(({ romanization, text }) => ({
    line: text,
    romanization: romanization ?? null,
  }));

  const romanizations = new Map([
    ...readWordSounds(earlier),
    ...readTileRomanizations({ ...content, sentences }),
  ]);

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
    place: readLessonPlace(inputs),
    romanizationOf: (text) =>
      readPhrase({ knownReadings: inputs.knownReadings, romanizations, text }),
  });

  const toKey = (word: string) => normalizeWordKey({ language: inputs.targetLanguage, word });
  const lessonWordKeys = new Set([...shared.wordIdsByText.keys()].map((text) => toKey(text)));

  const bankWordIds = await saveBankWords({
    organizationId: organization.id,
    provenance,
    readTiles: listReadTiles({
      language: inputs.targetLanguage,
      lines: sentences.map(({ romanization, sentence }) => ({ line: sentence, romanization })),
      manyRead: shared.manyRead,
    }),
    romanizations,
    targetLanguage: inputs.targetLanguage,
    texts: listVoicedBankWords({ sentences: stored.sentencesById, steps }).filter(
      (word) => !lessonWordKeys.has(toKey(word)),
    ),
  });

  const silent = await listLessonSilentAudio({
    sentenceIds: stored.sentenceIds,
    targetLanguage: inputs.targetLanguage,
    wordIds: [...shared.wordIdsByText.values(), ...bankWordIds],
  });

  return {
    rows: {
      content: stored.content,
      lessonId,
      provenance,
      sentenceIds: stored.sentenceIds,
      skillId: inputs.skillId,
      steps,
      targetLanguage: inputs.targetLanguage,
      wordIds: stored.wordIds,
    },
    silent,
  };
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
