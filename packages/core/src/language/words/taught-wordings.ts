import "server-only";
import { and, db, eq, matching, sql, tables } from "@zoonk/db";
import { segmentWords } from "@zoonk/utils/string";
import { selectFinishedLessonIds } from "../../lesson-player/_utils/finished-lessons";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type SerializedStep } from "../../player/contracts/prepare-lesson-data";
import { toLineKey } from "./find-words";

type Languages = { language: string; targetLanguage: string | null };

type Taught = { meaning: string; text: string };

const CLAUSE_END = /[.,;:!?…。、，！？；：]+/u;

function splitClauses(text: string): string[] {
  return text.split(CLAUSE_END).flatMap((clause) => clause.trim() || []);
}

/**
 * A line, and each phrase in it that has its own place in the translation: "Dobro, hvala" said as
 * "Fine, thank you" teaches that "hvala" is "thank you".
 */
function listTaught({ meaning, text }: Taught): Taught[] {
  const meanings = splitClauses(meaning);
  const texts = splitClauses(text);

  return meanings.length > 1 && meanings.length === texts.length
    ? [
        { meaning, text },
        ...texts.map((clause, index) => ({ meaning: meanings[index] ?? "", text: clause })),
      ]
    : [{ meaning, text }];
}

/** The sentence a screen asks the learner to come up with from its meaning alone. */
function getAskedSentence(step: PlayableLibraryStep): SerializedStep["sentence"] {
  if (step.kind === "spokenAnswer") {
    return step.listening?.sentence ?? null;
  }

  return step.kind === "reading" && "exercise" in step ? step.exercise.sentence : null;
}

async function loadTaught({
  language,
  lessonIds,
  meanings,
  targetLanguage,
  userId,
}: {
  language: string;
  lessonIds: readonly string[];
  meanings: readonly string[];
  targetLanguage: string;
  userId: string;
}): Promise<Taught[]> {
  const { lessonSentences, lessonWords, lessons, sentences, words } = tables;
  const finished = await selectFinishedLessonIds({ userId });

  const holdsMeaning = (
    translation: typeof lessonWords.translation | typeof lessonSentences.translation,
  ) =>
    sql`EXISTS (
      SELECT 1 FROM unnest(${sql.param([...meanings])}::text[]) AS asked(meaning)
      WHERE strpos(lower(${translation}), lower(asked.meaning)) > 0
    )`;

  const isMet = and(
    // One list, so the read starts from the learner's lessons and not from every one in the language.
    sql`${lessons.id} IN (${finished} UNION ALL SELECT unnest(${sql.param([...lessonIds])}::uuid[]))`,
    matching.lessons({ language, targetLanguage }),
  );

  const [fromSentences, fromWords] = await Promise.all([
    db
      .select({ meaning: lessonSentences.translation, text: sentences.sentence })
      .from(lessonSentences)
      .innerJoin(lessons, eq(lessons.id, lessonSentences.lessonId))
      .innerJoin(sentences, eq(sentences.id, lessonSentences.sentenceId))
      .where(and(isMet, holdsMeaning(lessonSentences.translation))),
    db
      .select({ meaning: lessonWords.translation, text: words.word })
      .from(lessonWords)
      .innerJoin(lessons, eq(lessons.id, lessonWords.lessonId))
      .innerJoin(words, eq(words.id, lessonWords.wordId))
      .where(and(isMet, holdsMeaning(lessonWords.translation))),
  ]);

  return [...fromSentences, ...fromWords];
}

/**
 * A screen that gives only a meaning asks for any line that has it, so another phrase the learner
 * was taught with the same meaning, in this lesson or one they finished, is as right as the
 * lesson's own. Internal: `userId` comes from the session.
 */
export async function withTaughtWordings({
  languages: { language, targetLanguage },
  lessonIds,
  steps,
  userId,
}: {
  languages: Languages;
  /** The lessons the screens are from. */
  lessonIds: readonly string[];
  steps: readonly PlayableLibraryStep[];
  /** Null for a lesson an organization gave, which has no other lessons to compare. */
  userId: string | null;
}): Promise<PlayableLibraryStep[]> {
  const meaningKey = (text: string) => toLineKey({ language, text });

  const meanings = steps.flatMap((step) => {
    const meaning = getAskedSentence(step)?.translation.replace(/[\p{P}\s]+$/u, "");
    return meaning ? [meaning] : [];
  });

  if (!targetLanguage || !userId || meanings.length === 0) {
    return [...steps];
  }

  const loaded = await loadTaught({ language, lessonIds, meanings, targetLanguage, userId });

  const taught = loaded
    .flatMap((line) => listTaught(line))
    .map((line) => ({
      key: toLineKey({ language: targetLanguage, text: line.text }),
      meaning: meaningKey(line.meaning),
      text: line.text,
    }));

  const withOthers = (exercise: SerializedStep): SerializedStep => {
    const { sentence } = exercise;

    if (!sentence) {
      return exercise;
    }

    const own = new Set(
      [sentence.sentence, ...sentence.otherSentenceOrders.map((order) => order.join(" "))].map(
        (text) => toLineKey({ language: targetLanguage, text }),
      ),
    );

    const meaning = meaningKey(sentence.translation);

    const others = new Map(
      taught
        .filter((line) => line.meaning === meaning && !own.has(line.key) && line.key.trim())
        .map((line) => [line.key, segmentWords(line.text)] as const),
    );

    return others.size === 0
      ? exercise
      : {
          ...exercise,
          sentence: {
            ...sentence,
            otherSentenceOrders: [...sentence.otherSentenceOrders, ...others.values()],
          },
        };
  };

  return steps.map((step) => {
    if (step.kind === "spokenAnswer") {
      return step.listening ? { ...step, listening: withOthers(step.listening) } : step;
    }

    return step.kind === "reading" && "exercise" in step
      ? { ...step, exercise: withOthers(step.exercise) }
      : step;
  });
}
