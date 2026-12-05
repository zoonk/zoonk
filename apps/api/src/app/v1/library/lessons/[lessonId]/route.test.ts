import { startLibraryLesson } from "@zoonk/core/lesson-player/start-library-lesson";
import { prisma } from "@zoonk/db";
import { languageLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { assert, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../../../../packages/core/src/_test-utils/mock-session";
import { GET as getLesson } from "./route";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

vi.mock("@zoonk/player/questions/tutor-suggestion-words", () => ({
  wordTutorSuggestions: vi.fn().mockResolvedValue([]),
}));

describe("GET /v1/library/lessons/{lessonId}", () => {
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

    const take = await prisma.spokenTake.create({
      data: {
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
      },
    });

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

    await expect(prisma.attempt.count({ where: { userId: learner.id } })).resolves.toBe(0);

    await expect(prisma.spokenTake.findUnique({ where: { id: take.id } })).resolves.toStrictEqual(
      take,
    );
  });
});
