import { type Item, db, sql } from "@zoonk/db";
import "server-only";
import { firstAnswersSql } from "@zoonk/db/anonymous-records";
import { clamp } from "@zoonk/utils/clamp";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";

const MIN_LEARNERS = 20;

const IRT_SCALING = 1.7;
const MAX_DIFFICULTY = 3;
/** Keeps an item everyone (or no one) got right finite on the logistic scale. */
const MIN_SHARE = 0.02;
const MIN_CHANGE = 0.01;
const DIFFICULTY_DECIMALS = 100;
const DEFAULT_OPTIONS = 4;

type AnswerCounts = { answers: number; correct: number; itemId: string };

function getGuessRate(item: Pick<Item, "content" | "format">): number {
  if (item.format === "trueFalse") {
    return 1 / 2;
  }

  if (item.format !== "multipleChoice") {
    return 0;
  }

  const options = isJsonObject(item.content) ? item.content.options : null;
  return 1 / (Array.isArray(options) && options.length > 1 ? options.length : DEFAULT_OPTIONS);
}

function estimateDifficulty({
  counts,
  guessRate,
}: {
  counts: AnswerCounts;
  guessRate: number;
}): number {
  const share = (counts.correct + 1) / (counts.answers + 2);

  const known = clamp((share - guessRate) / (1 - guessRate), MIN_SHARE, 1 - MIN_SHARE);

  const difficulty = Math.log((1 - known) / known) / IRT_SCALING;
  const bounded = clamp(difficulty, -MAX_DIFFICULTY, MAX_DIFFICULTY);

  return Math.round(bounded * DIFFICULTY_DECIMALS) / DIFFICULTY_DECIMALS;
}

function toRecalibration({
  counts,
  item,
}: {
  counts: AnswerCounts;
  item: Item | undefined;
}): { difficulty: number; id: string }[] {
  if (!item) {
    return [];
  }

  const difficulty = estimateDifficulty({ counts, guessRate: getGuessRate(item) });
  const moved = item.difficulty === null || Math.abs(item.difficulty - difficulty) >= MIN_CHANGE;

  return moved ? [{ difficulty, id: item.id }] : [];
}

async function countFirstAnswers(now: Date) {
  const since = new Date(now.getTime() - MS_PER_DAY);

  return db
    .execute<AnswerCounts>(sql`
    WITH recent AS (
      SELECT DISTINCT a.item_id FROM attempts a
      JOIN items i ON i.id = a.item_id
      WHERE a.answered_at >= ${since} AND a.answered_at < ${now} AND i.format <> 'essay'
    )
    SELECT item_id AS "itemId", count(*)::int AS answers,
      count(*) FILTER (WHERE is_correct)::int AS correct
    FROM ${firstAnswersSql(sql`SELECT item_id FROM recent`)} first_answers
    GROUP BY item_id
    HAVING count(*) >= ${MIN_LEARNERS}`)
    .then(({ rows }) => rows);
}

export async function recalibrateItemDifficulties({
  now = new Date(),
}: { now?: Date } = {}): Promise<{ recalibrated: number }> {
  const counts = await countFirstAnswers(now);

  if (counts.length === 0) {
    return { recalibrated: 0 };
  }

  const items = await db.query.items.findMany({
    where: { id: { in: counts.map((entry) => entry.itemId) } },
  });

  const byId = new Map(items.map((item) => [item.id, item]));

  const changed = counts.flatMap((entry) =>
    toRecalibration({ counts: entry, item: byId.get(entry.itemId) }),
  );

  if (changed.length === 0) {
    return { recalibrated: 0 };
  }

  await db.execute(sql`
    UPDATE items AS i SET difficulty = v.difficulty, updated_at = now()
    FROM unnest(
      ${sql.param(changed.map((entry) => entry.id))}::uuid[],
      ${sql.param(changed.map((entry) => entry.difficulty))}::float8[]
    ) AS v(id, difficulty)
    WHERE i.id = v.id`);

  return { recalibrated: changed.length };
}
