import "server-only";
import { getActiveSubscriptionFilter } from "@zoonk/auth/active-subscription";
import { matching, sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { type z } from "zod";
import { listCourseStarts } from "../catalog/sample-lessons";
import { drawnLessonsToFixSchema } from "./drawn-lesson-contract";
import { staffRead, staffTransaction } from "./read";

const LATELY_DAYS = 90;
/** How far down a plan still counts as about to be taken. */
const NEXT_ITEMS = 10;
/** Somebody who opened a lesson today may still be on it. */
const GONE_AFTER_DAYS = 1;

/**
 * A lesson anyone can take, written on a drawing nobody on staff has looked at yet. Languages and
 * companies' lessons are left out. `l` is the lesson.
 */
const TO_LOOK_AT = sql`
  l.content_status = 'completed' AND l.set_aside_at IS NULL AND l.visibility = 'public'
  AND l.owner_id IS NULL AND l.organization_id IS NULL AND l.target_language IS NULL
  AND EXISTS (
    SELECT 1 FROM library_steps s
    JOIN lesson_drawings d
      ON d.lesson_id = s.lesson_id AND d.id::text = s.content->'drawn'->>'drawing'
    WHERE s.lesson_id = l.id AND s.retired_at IS NULL AND NOT s.staged AND d.looked_at IS NULL
  )
`;

/** A run keeps its lesson as plain text, and the oldest ones name lessons of another product. */
const RUN_LESSON = sql`
  CASE WHEN pg_input_is_valid(e.content_ids->>'lessonId', 'uuid')
    THEN (e.content_ids->>'lessonId')::uuid END
`;

type Reason =
  /** Anyone can try it before having a goal. */
  | { kind: "sample" }
  /** The first lesson of a course many goals follow. */
  | { kind: "courseStart" }
  | { aboutToTake: number; kind: "paidLearners"; took: number }
  | { kind: "severalLearners"; took: number };

type Listed = { lessonId: string; why: Reason };

function since(days: number): Date {
  return new Date(Date.now() - days * MS_PER_DAY);
}

async function listStarts(): Promise<Listed[]> {
  const byLanguage = await Promise.all(
    SUPPORTED_LOCALES.map((language) => listCourseStarts(language)),
  );

  const starts = byLanguage.flat();
  const ids = starts.map(({ lessonId }) => lessonId);

  const { rows } = await staffTransaction((client) =>
    client.execute<{ id: string }>(
      sql`SELECT l.id FROM library_lessons l WHERE l.id = ANY(${sql.param(ids)}::uuid[]) AND ${TO_LOOK_AT}`,
    ),
  );

  const waiting = new Set(rows.map(({ id }) => id));

  return starts
    .filter(({ lessonId }) => waiting.has(lessonId))
    .toSorted((one, other) => Number(other.isSample) - Number(one.isSample))
    .map(({ isSample, lessonId }) => ({
      lessonId,
      why: { kind: isSample ? "sample" : "courseStart" },
    }));
}

async function listPaid(limit: number): Promise<Listed[]> {
  const { rows } = await staffTransaction((client) =>
    client.execute<{ id: string; next: number; took: number }>(sql`
      WITH paid AS (
        SELECT DISTINCT u.id FROM subscriptions
        JOIN users u ON u.id = subscriptions.reference_id AND NOT u.analytics_disabled
        WHERE ${matching.subscriptions(getActiveSubscriptionFilter(new Date()))}
      ),
      met AS (
        SELECT e.user_id, ${RUN_LESSON} AS lesson_id, true AS took
        FROM learning_events e JOIN paid ON paid.id = e.user_id
        WHERE e.kind = 'lesson' AND e.local_date >= ${since(LATELY_DAYS)}::date
        UNION
        SELECT g.user_id, next.lesson_id, false
        FROM goals g JOIN paid ON paid.id = g.user_id JOIN plans p ON p.goal_id = g.id
        CROSS JOIN LATERAL (
          SELECT i.lesson_id FROM plan_items i
          WHERE i.plan_id = p.id AND i.status = 'todo'
          ORDER BY i.position LIMIT ${NEXT_ITEMS}
        ) next
        WHERE g.status = 'active'
      )
      SELECT l.id,
        count(DISTINCT met.user_id) FILTER (WHERE met.took)::int AS took,
        count(DISTINCT met.user_id) FILTER (WHERE NOT met.took)::int AS next
      FROM met JOIN library_lessons l ON l.id = met.lesson_id
      WHERE ${TO_LOOK_AT}
      GROUP BY l.id
      ORDER BY count(DISTINCT met.user_id) DESC, l.id
      LIMIT ${limit}
    `),
  );

  return rows.map(({ id, next, took }) => ({
    lessonId: id,
    why: { aboutToTake: next, kind: "paidLearners", took },
  }));
}

async function listShared(limit: number): Promise<Listed[]> {
  const { rows } = await staffTransaction((client) =>
    client.execute<{ id: string; took: number }>(sql`
      SELECT l.id, count(DISTINCT e.user_id)::int AS took
      FROM learning_events e
      JOIN users u ON u.id = e.user_id AND NOT u.analytics_disabled
      JOIN library_lessons l ON l.id = ${RUN_LESSON}
      WHERE e.kind = 'lesson' AND e.local_date >= ${since(LATELY_DAYS)}::date AND ${TO_LOOK_AT}
      GROUP BY l.id
      HAVING count(DISTINCT e.user_id) > 1
      ORDER BY count(DISTINCT e.user_id) DESC, l.id
      LIMIT ${limit}
    `),
  );

  return rows.map(({ id, took }) => ({ lessonId: id, why: { kind: "severalLearners", took } }));
}

type Behavior = {
  /** Questions its learners asked the buddy on its screens. */
  buddyQuestions: number;
  /** Each question the lesson ends with, and how many got it wrong the first time. */
  firstTaps: { answered: number; question: string; wrong: number }[];
  /** People who started it and never got to the end. */
  left: number;
  /** The screen most of them left on, the first one being 1. */
  leftMostOn: { people: number; screen: number } | null;
  reports: number;
  started: number;
};

type LessonRow = Behavior & { id: string; language: string; title: string; version: number };

type LessonToFix = {
  language: string;
  learners: Behavior;
  lessonId: string;
  title: string;
  version: number;
  why: Reason[];
};

/** What learners did with each lesson since it was last written: counts, never who or what they said. */
async function readBehavior(ids: readonly string[]): Promise<LessonRow[]> {
  const { rows } = await staffTransaction((client) =>
    client.execute<LessonRow>(sql`
      WITH picked AS (
        SELECT l.id, l.language, l.title, max(s.version) AS version, min(s.created_at) AS written_at,
          array_agg(s.id) AS steps, array_agg(s.id::text) AS step_names
        FROM library_lessons l
        JOIN library_steps s ON s.lesson_id = l.id AND s.retired_at IS NULL AND NOT s.staged
        WHERE l.id = ANY(${sql.param(ids)}::uuid[])
        GROUP BY l.id
      ),
      runs AS (
        SELECT p.id, e.user_id, bool_or(e.ended_at IS NOT NULL) AS finished,
          max(e.started_at) AS last_at,
          (array_agg(e.place->>'stepId' ORDER BY e.started_at DESC))[1] AS step
        FROM picked p
        JOIN learning_events e ON e.content_ids @> jsonb_build_object('lessonId', p.id::text)
        JOIN users u ON u.id = e.user_id AND NOT u.analytics_disabled
        WHERE e.kind = 'lesson' AND e.started_at >= p.written_at
        GROUP BY p.id, e.user_id
      ),
      gone AS (
        SELECT * FROM runs WHERE NOT finished AND last_at < ${since(GONE_AFTER_DAYS)}
      ),
      firsts AS (
        SELECT DISTINCT ON (a.user_id, a.step_id) s.lesson_id, s.position, s.kind, s.content,
          a.answer, a.is_correct
        FROM picked p
        JOIN library_steps s ON s.id = ANY(p.steps)
        JOIN attempts a ON a.step_id = s.id AND a.from_lesson
        JOIN users u ON u.id = a.user_id AND NOT u.analytics_disabled
        ORDER BY a.user_id, a.step_id, a.answered_at
      ),
      taps AS (
        SELECT f.lesson_id, f.position, item.at, item.value->>'text' AS question,
          (f.answer->'answer'->'pairs'->>(item.value->>'id'))
            IS DISTINCT FROM (item.value->>'groupId') AS wrong
        FROM firsts f
        CROSS JOIN LATERAL jsonb_array_elements(f.content->'fields'->'items')
          WITH ORDINALITY AS item(value, at)
        WHERE f.kind = 'activity' AND f.content->'fields' ? 'drawn'
        UNION ALL
        SELECT f.lesson_id, f.position, 0, f.content->>'question', NOT f.is_correct
        FROM firsts f WHERE f.kind = 'check'
      )
      SELECT p.id, p.language, p.title, p.version::int AS version,
        (SELECT count(*)::int FROM runs r WHERE r.id = p.id) AS started,
        (SELECT count(*)::int FROM gone g WHERE g.id = p.id) AS "left",
        (
          SELECT jsonb_build_object('people', count(*), 'screen', s.position + 1)
          FROM gone g JOIN library_steps s ON s.id::text = g.step AND s.id = ANY(p.steps)
          WHERE g.id = p.id GROUP BY s.position ORDER BY count(*) DESC, s.position LIMIT 1
        ) AS "leftMostOn",
        (
          SELECT coalesce(jsonb_agg(to_jsonb(t) - 'position' - 'at' ORDER BY t.position, t.at), '[]')
          FROM (
            SELECT t.position, t.at, t.question, count(*)::int AS answered,
              count(*) FILTER (WHERE t.wrong)::int AS wrong
            FROM taps t WHERE t.lesson_id = p.id GROUP BY t.position, t.at, t.question
          ) t
        ) AS "firstTaps",
        (
          SELECT count(*)::int FROM lesson_questions q
          JOIN lesson_question_threads h ON h.id = q.thread_id
          JOIN users u ON u.id = h.user_id AND NOT u.analytics_disabled
          WHERE q.library_step_id = ANY(p.steps)
        ) AS "buddyQuestions",
        (
          SELECT count(*)::int FROM feedback f LEFT JOIN users u ON u.id = f.user_id
          WHERE f.created_at >= p.written_at AND u.analytics_disabled IS NOT TRUE
            AND (
              (f.context->>'contentKind' = 'lesson' AND f.context->>'contentId' = p.id::text)
              OR (f.context->>'contentKind' = 'step'
                AND f.context->>'contentId' = ANY(p.step_names))
            )
        ) AS reports
      FROM picked p
    `),
  );

  return rows;
}

/**
 * The drawn lessons to look at next: what a newcomer meets first, then what people who pay take or
 * are about to, then what several people took. Each says why it's here and what its learners did.
 */
export function listDrawnLessonsToFix(input: unknown) {
  return staffRead<{ lessons: LessonToFix[] }, z.infer<typeof drawnLessonsToFixSchema>>({
    call: { model: "Lesson", verb: "drawnLessonsToFix" },
    input,
    run: async ({ limit }) => {
      const groups = await Promise.all([listStarts(), listPaid(limit), listShared(limit)]);
      const reasons = Map.groupBy(groups.flat(), ({ lessonId }) => lessonId);
      const picked = [...reasons].slice(0, limit);
      const behavior = await readBehavior(picked.map(([id]) => id));
      const byId = new Map(behavior.map((row) => [row.id, row]));

      const lessons = picked.flatMap(([lessonId, listed]): LessonToFix[] => {
        const row = byId.get(lessonId);

        if (!row) {
          return [];
        }

        const { id: _id, language, title, version, ...learners } = row;
        const why = listed.map((one) => one.why);
        return [{ language, learners, lessonId, title, version, why }];
      });

      return { data: { lessons }, rows: lessons.length };
    },
    schema: drawnLessonsToFixSchema,
  });
}
