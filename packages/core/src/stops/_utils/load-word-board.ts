import "server-only";
import { randomUUID } from "node:crypto";
import { type Goal, queryRows, sql } from "@zoonk/db";
import { readStringArray } from "@zoonk/utils/json";
import { getLanguageName } from "@zoonk/utils/languages";
import { normalizeString } from "@zoonk/utils/string";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { type PathItem } from "../../plans/path/path-items";
import { type WordBoard } from "../../sessions/block-payload";
import {
  MAX_LIGHT_MATCH_PAIRS,
  MAX_MATCH_LABEL_LENGTH,
  isShortMatchLabel,
} from "../../sessions/capsules";

const MIN_PAIRS = 3;
const CANDIDATES = 100;

type Candidate = Omit<WordBoard["pairs"][number], "reviewedAt"> & {
  reviewedAt: Date | null;
  senses: readonly string[];
  skillId: string;
};

type Pair = Pick<Candidate, "left" | "right" | "senses">;

function conflicts(word: Pair, meaning: Pair): boolean {
  return (
    normalizeString(word.left) === normalizeString(meaning.left) ||
    word.senses.some((sense) => normalizeString(sense) === normalizeString(meaning.right))
  );
}

function fitsBoard(row: Pair, chosen: readonly Pair[]): boolean {
  return (
    isShortMatchLabel(row.left) &&
    isShortMatchLabel(row.right) &&
    !chosen.some((other) => conflicts(row, other) || conflicts(other, row))
  );
}

function choosePairs(rows: Candidate[]) {
  const chosen: Candidate[] = [];

  for (const row of rows) {
    if (!row.due && (chosen.length === 0 || chosen.length >= MIN_PAIRS)) {
      break;
    }

    if (fitsBoard(row, chosen)) {
      chosen.push(row);
    }

    if (chosen.length === MAX_LIGHT_MATCH_PAIRS) {
      break;
    }
  }

  return chosen;
}

function getBoardTitle({
  language,
  targetLanguage,
}: {
  language: string;
  targetLanguage: string;
}): string {
  const from = getLanguageName({ targetLanguage, userLanguage: language });
  return `${from} → ${getLanguageName({ targetLanguage: language })}`;
}

export type TaughtWord = { left: string; right: string; storedMeaning: string; wordId: string };

/**
 * A match board of words a practice's lessons just taught, in the order given. None of them is due,
 * so a right match minutes after the lesson leaves the word's review on its day, and a miss brings
 * it back tomorrow. Null with too few words that fit a board.
 */
export async function loadTaughtWordBoard({
  goal: { language, targetLanguage, userId },
  skillId,
  words,
}: {
  goal: { language: string; targetLanguage: string; userId: string };
  skillId: string;
  words: readonly TaughtWord[];
}): Promise<WordBoard | null> {
  const chosen: (TaughtWord & Pair)[] = [];

  for (const word of words) {
    const senses = words.filter((other) => other.left === word.left).map((other) => other.right);

    if (chosen.length < MAX_LIGHT_MATCH_PAIRS && fitsBoard({ ...word, senses }, chosen)) {
      chosen.push({ ...word, senses });
    }
  }

  if (chosen.length < MIN_PAIRS) {
    return null;
  }

  const reviews = await queryRows(
    sql`
    SELECT taught.meaning, coalesce(r.stage, 0) AS stage, r.last_reviewed_at AS "reviewedAt"
    FROM (
      SELECT word_id, lower(normalize(btrim(translation))) AS meaning, place
      FROM unnest(
        ${chosen.map((word) => word.wordId)}::uuid[],
        ${chosen.map((word) => word.storedMeaning)}::text[]
      ) WITH ORDINALITY AS pair(word_id, translation, place)
    ) taught
    LEFT JOIN word_meaning_reviews r
      ON r.user_id = ${userId}::uuid AND r.word_id = taught.word_id
      AND r.user_language = ${language} AND r.meaning = taught.meaning
    ORDER BY taught.place
  `,
    {
      meaning: "pg/text@1",
      reviewedAt: { codecId: "pg/timestamp-date@1", nullable: true },
      stage: "pg/int4@1",
    },
  );

  return {
    id: randomUUID(),
    language,
    pairs: chosen.flatMap(({ left, right, wordId }, index) => {
      const review = reviews[index];

      return review
        ? [
            {
              due: false,
              left,
              meaning: review.meaning,
              reviewedAt: review.reviewedAt?.toISOString() ?? null,
              right,
              stage: review.stage,
              wordId,
            },
          ]
        : [];
    }),
    question: getBoardTitle({ language, targetLanguage }),
    skillId,
  };
}

export async function loadWordBoard({
  goal,
  items,
  today,
  timeZone,
}: {
  goal: Goal;
  items: readonly PathItem[];
  today: Date;
  timeZone: string;
}): Promise<WordBoard | null> {
  const { userId, language, targetLanguage } = goal;

  if (goal.kind !== "language" || !targetLanguage) {
    return null;
  }

  const lessonIds = items.flatMap((item) =>
    item.lessonId && item.status === "done" ? [item.lessonId] : [],
  );

  if (lessonIds.length === 0) {
    return null;
  }

  const start = getStartOfLocalDay({ localDate: today, timeZone });

  const rows = await queryRows(
    sql`
    WITH taught AS (
      SELECT DISTINCT ON (w.id, lower(normalize(btrim(lw.translation))))
        w.id AS "wordId", btrim(w.word) AS "left", btrim(lw.translation) AS "right",
        lower(normalize(btrim(lw.translation))) AS meaning, ls.skill_id AS "skillId",
        learned.learned_at
      FROM learner_words learned
      JOIN words w ON w.id = learned.word_id
      JOIN lesson_words lw ON lw.word_id = w.id
      JOIN library_lessons l ON l.id = lw.lesson_id
      JOIN lesson_skills ls ON ls.lesson_id = l.id
      WHERE learned.user_id = ${userId}::uuid AND learned.language = ${targetLanguage}
        AND learned.learned_at < ${start} AND w.target_language = ${targetLanguage}
        AND l.id = ANY(${lessonIds}::uuid[]) AND l.language = ${language}
        AND l.target_language = ${targetLanguage} AND l.set_aside_at IS NULL
        AND (l.visibility = 'public' OR l.owner_id = ${userId}::uuid)
        AND EXISTS (
          SELECT 1 FROM library_steps s JOIN attempts a ON a.step_id = s.id
          WHERE s.lesson_id = l.id AND s.word_id = w.id AND s.kind IN ('vocabulary', 'translation')
            AND a.user_id = learned.user_id AND a.from_lesson AND a.is_correct AND a.answered_at < ${start}
        )
      ORDER BY w.id, lower(normalize(btrim(lw.translation))), l.id, ls.skill_id
    )
    SELECT taught.*, jsonb_agg(taught.meaning) OVER (PARTITION BY lower(normalize(taught."left"))) AS senses,
      coalesce(r.stage, 0) AS stage, r.last_reviewed_at AS "reviewedAt",
      (r.due_on IS NULL OR r.due_on <= ${today}::date) AS due
    FROM taught LEFT JOIN word_meaning_reviews r
      ON r.user_id = ${userId}::uuid AND r.word_id = taught."wordId"
      AND r.user_language = ${language} AND r.meaning = taught.meaning
    WHERE char_length(taught."left") BETWEEN 1 AND ${MAX_MATCH_LABEL_LENGTH}
      AND char_length(taught."right") BETWEEN 1 AND ${MAX_MATCH_LABEL_LENGTH}
    ORDER BY due DESC, coalesce(r.stage = 0, false) DESC, coalesce(r.due_on, taught.learned_at),
      taught."wordId", taught.meaning
    LIMIT ${CANDIDATES}
  `,
    {
      due: "pg/bool@1",
      left: "pg/text@1",
      meaning: "pg/text@1",
      reviewedAt: { codecId: "pg/timestamp-date@1", nullable: true },
      right: "pg/text@1",
      senses: "pg/jsonb@1",
      skillId: "pg/text@1",
      stage: "pg/int4@1",
      wordId: "pg/text@1",
    },
  );

  const chosen = choosePairs(rows.map((row) => ({ ...row, senses: readStringArray(row.senses) })));
  const first = chosen[0];

  if (!first || chosen.length < MIN_PAIRS) {
    return null;
  }

  return {
    id: getAnswerAttemptId({
      key: today.toISOString(),
      questionId: `wordMeanings:${goal.id}`,
      userId,
    }),
    language,
    pairs: await inLearnerScript(
      chosen.map(({ due, left, meaning, reviewedAt, right, stage, wordId }) => ({
        due,
        left,
        meaning,
        reviewedAt: reviewedAt?.toISOString() ?? null,
        right,
        stage,
        wordId,
      })),
      { fresh: true, language: targetLanguage, userId },
    ),
    question: getBoardTitle({ language, targetLanguage }),
    skillId: first.skillId,
  };
}
