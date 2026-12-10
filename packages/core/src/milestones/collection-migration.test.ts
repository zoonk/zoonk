import { readFileSync } from "node:fs";
import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../../db/src/prisma/migrations/20261209144500_collection_glasses/migration.sql",
    import.meta.url,
  ),
  "utf8",
);

const backfill = migration.slice(
  migration.indexOf("WITH boss_wins"),
  migration.lastIndexOf("COMMIT"),
);

const START = Date.UTC(2026, 0, 1);

function day(offset: number): Date {
  return new Date(START + offset * 86_400_000);
}

describe("Collection glasses migration", () => {
  it("backfills the earliest surviving proof, preserves existing rows and ignores standalone speaking mocks", async () => {
    const rows = await prisma.$transaction(async (tx) => {
      const tables = [
        "milestones (user_id text, kind text, key text, earned_at timestamp, shown_at timestamp, UNIQUE (user_id, kind, key))",
        "learning_events (id int GENERATED ALWAYS AS IDENTITY, user_id text, kind text, lesson_kind text, ended_at timestamp, started_at timestamp, correct_answers int, incorrect_answers int, content_ids jsonb)",
        "daily_progress (user_id text, date date, lessons_completed int)",
        "study_sessions (id int, user_id text)",
        "study_session_blocks (session_id int, kind text, status text, completed_at timestamp, updated_at timestamp)",
        "lesson_questions (thread_id int, created_at timestamp)",
        "lesson_question_threads (id int, user_id text)",
        "language_conversations (user_id text, status text, ended_at timestamp)",
        "mock_exams (user_id text, status text, finished_at timestamp)",
        "saved_mind_maps (user_id text, created_at timestamp)",
        "attempts (user_id text, answered_at timestamp, answer jsonb)",
      ];

      await Promise.all(
        tables.map((table) => tx.$executeRawUnsafe(`CREATE TEMP TABLE ${table} ON COMMIT DROP`)),
      );

      await Promise.all([
        tx.$executeRaw`INSERT INTO milestones VALUES ('learner', 'glasses', 'diamond', ${day(45)}, NULL)`,
        tx.$executeRaw`INSERT INTO learning_events
        (user_id, kind, lesson_kind, ended_at, correct_answers, incorrect_answers, content_ids)
        VALUES
        ('learner', 'checkpoint', 'boss', ${day(1)}, 6, 4, '{}'),
        ('learner', 'checkpoint', 'boss', ${day(3)}, 7, 3, '{}'),
        ('learner', 'checkpoint', 'finalBoss', ${day(8)}, 8, 2, '{}'),
        ('learner', 'checkpoint', 'weeklyChallenge', ${day(1)}, 7, 3, '{"conversationId":"speaking"}'),
        ('learner', 'checkpoint', 'weeklyTrickster', ${day(4)}, 2, 8, '{}'),
        ('learner', 'review', 'pronunciationReview', ${day(2)}, 0, 1, '{}'),
        ('speaker', 'mock', 'examSpeaking', ${day(1)}, 8, 2, '{}')`,
        tx.$executeRaw`INSERT INTO learning_events (user_id, kind, lesson_kind, ended_at)
        SELECT 'learner', 'review', 'capsule', ${day(0)}::timestamp + make_interval(days => n)
        FROM generate_series(1, 51) n`,
        tx.$executeRaw`INSERT INTO daily_progress
        SELECT 'learner', DATE '2026-01-01' + n, CASE WHEN n = 1 THEN 0 ELSE 1 END
        FROM generate_series(1, 9) n
        UNION ALL
        SELECT 'speaker', DATE '2026-01-01' + n, 1 FROM generate_series(1, 6) n`,
        tx.$executeRaw`INSERT INTO study_sessions VALUES (1, 'learner')`,
        tx.$executeRaw`INSERT INTO study_session_blocks VALUES (1, 'produce', 'completed', ${day(9)}, ${day(10)})`,
        tx.$executeRaw`INSERT INTO lesson_question_threads VALUES (1, 'learner'), (2, 'speaker')`,
        tx.$executeRaw`INSERT INTO lesson_questions VALUES (1, ${day(11)}), (2, ${day(13)}), (2, ${day(12)})`,
        tx.$executeRaw`INSERT INTO language_conversations VALUES
        ('learner', 'stopped', ${day(1)}), ('learner', 'completed', ${day(5)}), ('speaker', 'completed', ${day(6)})`,
        tx.$executeRaw`INSERT INTO mock_exams VALUES ('learner', 'finished', ${day(10)})`,
        tx.$executeRaw`INSERT INTO saved_mind_maps VALUES ('learner', ${day(22)}), ('learner', ${day(12)})`,
        tx.$executeRaw`INSERT INTO attempts VALUES
        ('learner', ${day(1)}, '{"fixedMistakeIds":[]}'), ('learner', ${day(2)}, '{"fixedMistakeIds":"unknown"}'),
        ('learner', ${day(19)}, '{"fixedMistakeIds":["a"]}'), ('learner', ${day(15)}, '{"fixedMistakeIds":["b"]}')`,
      ]);

      await tx.$executeRawUnsafe(backfill);
      await tx.$executeRawUnsafe(backfill);

      return tx.$queryRaw<
        { user_id: string; key: string; earned_on: number; shown_on: number | null }[]
      >`
      SELECT user_id, key,
        (earned_at::date - DATE '2026-01-01') AS earned_on,
        (shown_at::date - DATE '2026-01-01') AS shown_on
      FROM milestones ORDER BY user_id, key
    `;
    });

    expect(
      rows.map(({ earned_on, key, shown_on, user_id }) => [user_id, key, earned_on, shown_on]),
    ).toStrictEqual([
      ["learner", "aviator", 4, 4],
      ["learner", "catEye", 8, 8],
      ["learner", "diamond", 45, null],
      ["learner", "flipUp", 15, 15],
      ["learner", "goggles", 10, 10],
      ["learner", "halfMoon", 9, 9],
      ["learner", "heart", 5, 5],
      ["learner", "hexagon", 12, 12],
      ["learner", "monocle", 8, 8],
      ["learner", "retro", 50, 50],
      ["learner", "shutter", 2, 2],
      ["learner", "star", 3, 3],
      ["speaker", "diamond", 12, 12],
      ["speaker", "heart", 6, 6],
    ]);
  });

  it("stores multiword glasses enum labels in snake case", async () => {
    const [row] = await prisma.$queryRaw<{ labels: string[] }[]>`
      SELECT enum_range(NULL::"BuddyGlasses")::text[] AS labels
    `;

    expect(row?.labels).toContain("half_moon");
    expect(row?.labels).toContain("flip_up");
  });
});
