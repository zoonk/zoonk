import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { isSameLanguage } from "@zoonk/utils/languages";
import { readDatabaseFacts } from "../../_utils/read-database-facts";
import { MAX_SENTENCE_ORDERS_ATTEMPTS } from "../../library/language/sentence-orders-constants";
import { listTargetBankWords } from "../../player/contracts/build-word-bank-options";
import { type ExerciseResources, serializeStep } from "../../player/contracts/prepare-lesson-data";
import { type PlayableLibraryStep, type PlayableWordHints } from "../playable-lesson";
import {
  type LessonPairResources,
  type PlayableStepRow,
  type ScreenRow,
  isExerciseRow,
  isTeachingKind,
  readTeachingScreen,
  toExerciseInput,
  toPlayableSteps,
} from "./playable-step";
import { withPracticeGuide } from "./practice-guide";

const NO_RESOURCES: LessonPairResources = {
  distractorWords: [],
  lessonSentences: [],
  lessonWords: [],
  sentenceWords: [],
  wordHints: new Map(),
};

type ExerciseLesson = {
  id: string;
  language: string;
  sentenceOrdersAttempts: number;
  targetLanguage: string | null;
};

type WordRow = {
  audioUrl: string | null;
  id: string;
  pronunciations: { pronunciation: string; tip: string | null }[];
  romanization: string | null;
  word: string;
};

function toWordData({
  distractors,
  pronunciation,
  translation,
  word,
}: {
  distractors: string[];
  pronunciation: string | null;
  translation: string;
  word: WordRow;
}) {
  return {
    audioUrl: word.audioUrl,
    distractors,
    id: word.id,
    pronunciation: pronunciation ?? word.pronunciations[0]?.pronunciation ?? null,
    romanization: word.romanization,
    translation,
    word: word.word,
  };
}

async function loadTargetWords({
  targetLanguage,
  texts,
  tx,
}: {
  targetLanguage: string;
  texts: string[];
  tx: TransactionClient;
}) {
  if (texts.length === 0) {
    return [];
  }

  // Later rows win a tile's merged audio, so the oldest voiced spelling comes last.
  return tx.word.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { audioUrl: true, id: true, romanization: true, word: true },
    where: {
      readingKey: "",
      targetLanguage,
      word: { in: [...new Set(texts)], mode: "insensitive" },
    },
  });
}

async function loadExerciseResources({
  forCompletion = false,
  lesson,
  rows,
  tx,
}: {
  lesson: ExerciseLesson;
  forCompletion?: boolean;
  rows: ScreenRow[];
  tx: TransactionClient;
}): Promise<LessonPairResources> {
  const { targetLanguage } = lesson;

  if (!targetLanguage || !rows.some((row) => row.wordId || row.sentenceId)) {
    return NO_RESOURCES;
  }

  const [lessonWords, lessonSentences] = await readDatabaseFacts(
    tx,
    () =>
      tx.lessonWord.findMany({
        include: {
          word: { include: { pronunciations: { where: { userLanguage: lesson.language } } } },
        },
        orderBy: { position: "asc" },
        where: { lessonId: lesson.id },
      }),
    () =>
      tx.lessonSentence.findMany({
        include: { sentence: true },
        orderBy: { position: "asc" },
        where: { lessonId: lesson.id },
      }),
  );

  const bankWords = forCompletion
    ? []
    : listTargetBankWords({
        sentences: new Map(
          lessonSentences.map((link) => [
            link.sentenceId,
            { distractors: link.distractors, sentence: link.sentence.sentence },
          ]),
        ),
        steps: rows,
      });

  const targetWords = forCompletion
    ? []
    : await loadTargetWords({
        targetLanguage,
        texts: [...lessonWords.flatMap((link) => link.distractors), ...bankWords],
        tx,
      });

  const words = lessonWords.map((link) => toWordData(link));

  return {
    distractorWords: targetWords.filter(
      (target) => !words.some((word) => word.word.toLowerCase() === target.word.toLowerCase()),
    ),
    lessonSentences: lessonSentences.map((link) => ({
      audioUrl: link.sentence.audioUrl,
      distractors: link.distractors,
      explanation: link.explanation,
      id: link.sentence.id,
      ordersPending:
        link.ordersOwedAt !== null && lesson.sentenceOrdersAttempts < MAX_SENTENCE_ORDERS_ATTEMPTS,
      otherSentenceOrders: link.otherSentenceOrders,
      otherTranslationOrders: link.otherTranslationOrders,
      romanization: link.sentence.romanization,
      sentence: link.sentence.sentence,
      translation: link.translation,
      translationDistractors: link.translationDistractors,
    })),
    lessonWords: words,
    sentenceWords: words,
    wordHints: new Map(
      lessonWords.flatMap((link): [string, PlayableWordHints][] => {
        const note = link.note ?? null;

        const pronunciationTip =
          link.pronunciation === null
            ? (link.word.pronunciations[0]?.tip ?? null)
            : link.pronunciationTip;

        return note || pronunciationTip ? [[link.wordId, { note, pronunciationTip }]] : [];
      }),
    ),
  };
}

function isOwnLanguage(lesson: ExerciseLesson) {
  return lesson.targetLanguage
    ? isSameLanguage({ learnerLanguage: lesson.language, targetLanguage: lesson.targetLanguage })
    : false;
}

export type CompletionStep = Pick<PlayableLibraryStep, "id" | "kind"> & {
  dictation: boolean;
  isInteractiveTimeline: boolean;
  isMatch: boolean;
  explore?: boolean;
  skillId?: string | null;
};

function completionStep({
  resources,
  row,
  sameLanguage,
}: {
  resources: ExerciseResources;
  row: ScreenRow;
  sameLanguage: boolean;
}): CompletionStep | null {
  const { id, kind } = row;

  if (isTeachingKind(kind)) {
    const screen = readTeachingScreen(kind, row);

    if (!screen) {
      return null;
    }

    const activity = kind === "activity" && "template" in screen.content ? screen.content : null;

    return {
      dictation: false,
      explore: activity?.check.kind === "explore",
      id,
      isInteractiveTimeline:
        activity?.template === "timeline" && activity.check.kind === "interaction",
      isMatch: activity?.template === "matchPairs",
      kind,
      skillId: row.skillId,
    };
  }

  if (!isExerciseRow(row)) {
    return null;
  }

  const [input] = toExerciseInput({ resources, row, sameLanguage });
  const exercise = input && serializeStep(input);

  return exercise
    ? {
        dictation: kind === "listening" && exercise.sentence?.readsItself === true,
        id,
        isInteractiveTimeline: false,
        isMatch: kind === "matchColumns",
        kind: row.kind,
      }
    : null;
}

export async function loadCompletionScreens(lesson: ExerciseLesson & { steps: ScreenRow[] }) {
  const resources = await loadExerciseResources({
    forCompletion: true,
    lesson,
    rows: lesson.steps,
    tx: prisma,
  });

  const sameLanguage = isOwnLanguage(lesson);

  return lesson.steps.flatMap((row) => completionStep({ resources, row, sameLanguage }) ?? []);
}

export async function loadPlayableSteps({
  lesson,
  rows,
  tx = prisma,
}: {
  lesson: ExerciseLesson;
  rows: PlayableStepRow[];
  tx?: TransactionClient;
}): Promise<PlayableLibraryStep[]> {
  const resources = await loadExerciseResources({ lesson, rows, tx });

  const sameLanguage = isOwnLanguage(lesson);

  const languages = {
    language: lesson.language,
    targetLanguage: lesson.targetLanguage ?? lesson.language,
  };

  const steps = toPlayableSteps({ languages, resources, rows, sameLanguage });
  return steps.map((step) => withPracticeGuide(step, languages));
}
