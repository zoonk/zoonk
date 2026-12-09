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

describe("Collection glasses migration", () => {
  it("backfills the earliest surviving proof, preserves existing rows and ignores standalone speaking mocks", async () => {
    const rows = await prisma.$transaction(async (tx) => {
      const tables = [
        "milestones (user_id text, kind text, key text, earned_at int, shown_at int, UNIQUE (user_id, kind, key))",
        "learning_events (id int GENERATED ALWAYS AS IDENTITY, user_id text, kind text, lesson_kind text, ended_at int, started_at int, correct_answers int, incorrect_answers int, content_ids jsonb)",
        "study_sessions (id int, user_id text, local_date date, full_meal_at int)",
        "study_session_blocks (session_id int, kind text, status text, completed_at int, updated_at int)",
        "lesson_questions (thread_id int, created_at int)",
        "lesson_question_threads (id int, user_id text)",
        "language_conversations (user_id text, status text, ended_at int)",
        "mock_exams (user_id text, status text, finished_at int)",
        "saved_mind_maps (user_id text, created_at int)",
        "attempts (user_id text, answered_at int, answer jsonb)",
      ];

      await Promise.all(
        tables.map((table) => tx.$executeRawUnsafe(`CREATE TEMP TABLE ${table} ON COMMIT DROP`)),
      );

      await Promise.all([
        tx.$executeRaw`INSERT INTO milestones VALUES ('learner', 'glasses', 'diamond', 45, NULL)`,
        tx.$executeRaw`INSERT INTO learning_events
        (user_id, kind, lesson_kind, ended_at, correct_answers, incorrect_answers, content_ids)
        VALUES
        ('learner', 'checkpoint', 'boss', 1, 6, 4, '{}'),
        ('learner', 'checkpoint', 'boss', 3, 7, 3, '{}'),
        ('learner', 'checkpoint', 'finalBoss', 8, 8, 2, '{}'),
        ('learner', 'checkpoint', 'weeklyChallenge', 1, 7, 3, '{"conversationId":"speaking"}'),
        ('learner', 'checkpoint', 'weeklyTrickster', 4, 2, 8, '{}'),
        ('learner', 'review', 'pronunciationReview', 2, 0, 1, '{}'),
        ('speaker', 'mock', 'examSpeaking', 1, 8, 2, '{}')`,
        tx.$executeRaw`INSERT INTO learning_events (user_id, kind, lesson_kind, ended_at)
        SELECT 'learner', 'review', 'capsule', day FROM generate_series(1, 51) day`,
        tx.$executeRaw`INSERT INTO study_sessions
        SELECT day, 'learner', DATE '2026-01-01' + day, day FROM generate_series(1, 8) day
        UNION ALL
        SELECT day + 20, 'speaker', DATE '2026-01-01' + day, day FROM generate_series(1, 6) day
        UNION ALL
        VALUES (10, 'learner', DATE '2026-01-02', 2), (30, 'speaker', DATE '2026-01-02', 2)`,
        tx.$executeRaw`INSERT INTO study_session_blocks VALUES (1, 'produce', 'completed', 9, 10)`,
        tx.$executeRaw`INSERT INTO lesson_question_threads VALUES (1, 'learner'), (2, 'speaker')`,
        tx.$executeRaw`INSERT INTO lesson_questions VALUES (1, 11), (2, 13), (2, 12)`,
        tx.$executeRaw`INSERT INTO language_conversations VALUES
        ('learner', 'stopped', 1), ('learner', 'completed', 5), ('speaker', 'completed', 6)`,
        tx.$executeRaw`INSERT INTO mock_exams VALUES ('learner', 'finished', 10)`,
        tx.$executeRaw`INSERT INTO saved_mind_maps VALUES ('learner', 22), ('learner', 12)`,
        tx.$executeRaw`INSERT INTO attempts VALUES
        ('learner', 1, '{"fixedMistakeIds":[]}'), ('learner', 2, '{"fixedMistakeIds":"unknown"}'),
        ('learner', 19, '{"fixedMistakeIds":["a"]}'), ('learner', 15, '{"fixedMistakeIds":["b"]}')`,
      ]);

      await tx.$executeRawUnsafe(backfill);
      await tx.$executeRawUnsafe(backfill);

      return tx.$queryRaw<
        { user_id: string; key: string; earned_at: number; shown_at: number | null }[]
      >`
      SELECT user_id, key, earned_at, shown_at FROM milestones ORDER BY user_id, key
    `;
    });

    expect(
      rows.map(({ earned_at, key, shown_at, user_id }) => [user_id, key, earned_at, shown_at]),
    ).toStrictEqual([
      ["learner", "aviator", 4, 4],
      ["learner", "catEye", 7, 7],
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
