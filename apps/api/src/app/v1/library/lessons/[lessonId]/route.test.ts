import { startLibraryLesson } from "@zoonk/core/lesson-player/start-library-lesson";
import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  languageLessonFixture,
  playableLessonFixture,
} from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NextRequest } from "next/server";
import { assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../../../../packages/core/src/_test-utils/mock-session";
import { POST as savePlace } from "./place/route";
import { GET as getLesson } from "./route";
import { POST as start } from "./starts/route";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

vi.mock("@zoonk/player/questions/tutor-suggestion-words", () => ({
  wordTutorSuggestions: vi.fn().mockResolvedValue([]),
}));

describe("GET /v1/library/lessons/{lessonId}", () => {
  it("keeps a reveal without a picked option across the lesson read and the next Start", async () => {
    const [learner, { lesson, steps }] = await Promise.all([
      userFixture(),
      playableLessonFixture({ steps: ["hook", "explanation", "check"] }),
    ]);

    const [guess, reading] = steps;
    assert(guess && reading);
    mockSession(learner.id);
    const path = `http://localhost/v1/library/lessons/${lesson.id}`;
    const context = { params: Promise.resolve({ lessonId: lesson.id }) };
    const input = { timeZone: "UTC" };
    const opened = await startLibraryLesson({ input, lessonId: lesson.id });
    assert(opened.status === "started");

    const place = {
      atMap: false,
      examples: [],
      guesses: [{ optionId: null, stepId: guess.id }],
      missing: [],
      samples: [],
      stepId: reading.id,
    };

    const saved = await savePlace(
      new NextRequest(`${path}/place`, {
        body: JSON.stringify({ place, runId: opened.run.runId }),
        method: "POST",
      }),
      context,
    );

    await expect(saved.json()).resolves.toStrictEqual({ status: "updated" });

    const visit = await getLesson(new Request(path), context);

    await expect(visit.json()).resolves.toMatchObject({ place, resume: [] });

    const reopened = await start(
      new NextRequest(`${path}/starts`, { body: JSON.stringify(input), method: "POST" }),
      context,
    );

    await expect(reopened.json()).resolves.toMatchObject({ answers: [], place });
  });

  it("reopens a held spoken answer with its wrong verdict and leaves it held", async () => {
    const [learner, { lesson, sentence, steps }] = await Promise.all([
      userFixture(),
      languageLessonFixture(),
    ]);

    const spoken = steps.find((step) => step.kind === "spokenAnswer");
    assert(spoken);

    mockSession(learner.id);

    await expect(
      startLibraryLesson({ input: { timeZone: "UTC" }, lessonId: lesson.id }),
    ).resolves.toMatchObject({ status: "started" });

    const transcript = "How much is the hent?";

    const take = foundRow(
      await db
        .insert(tables.spokenTakes)
        .values({
          audioSha256: "0".repeat(64),
          context: { score: 0.5 },
          id: crypto.randomUUID(),
          language: "en",
          lessonId: lesson.id,
          mediaType: "audio/webm",
          questionId: spoken.id,
          surface: "lesson",
          targetText: sentence.sentence,
          transcript,
          userId: learner.id,
          userLanguage: "pt",
          words: [],
        })
        .returning(),
    );

    const response = await getLesson(
      new Request(`http://localhost/v1/library/lessons/${lesson.id}`),
      { params: Promise.resolve({ lessonId: lesson.id }) },
    );

    expect(response.status).toBe(200);

    await expect(response.json()).resolves.toMatchObject({
      resume: [
        {
          answer: null,
          isCorrect: false,
          result: { answerText: transcript, checked: true, isCorrect: false, score: 0.5 },
          stepId: spoken.id,
        },
      ],
      status: "ready",
    });

    await expect(db.$count(tables.attempts, eq(tables.attempts.userId, learner.id))).resolves.toBe(
      0,
    );

    await expect(db.query.spokenTakes.findFirst({ where: { id: take.id } })).resolves.toStrictEqual(
      take,
    );
  });
});
