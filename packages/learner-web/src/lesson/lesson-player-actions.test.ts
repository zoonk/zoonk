import { checkLessonStep } from "@zoonk/core/lesson-player/check-lesson-step";
import { startLibraryLesson } from "@zoonk/core/lesson-player/start-library-lesson";
import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { LOCALE_HEADER } from "../i18n/routing";
import { completeLibraryLessonAction } from "./lesson-player-actions";

const viewer = vi.hoisted(() => ({ user: { id: "" } }));

vi.mock("@zoonk/core/users/get-session", () => ({
  getLearnerSession: async () => viewer,
  getSession: async () => viewer,
}));

vi.mock("next/headers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  headers: async () => new Headers({ [LOCALE_HEADER]: "pt" }),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  after: vi.fn(),
}));

describe(completeLibraryLessonAction, () => {
  it("only reopens a lesson for a tab that cannot send the missing timeline dates", async () => {
    const user = await userFixture();
    viewer.user.id = user.id;

    const { lesson, steps } = await playableLessonFixture({
      steps: [
        { content: activityContentFixtures.timeline, kind: "activity" },
        "fillBlank",
        "summary",
      ],
    });

    const session = await studySessionFixture({ userId: user.id });
    await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });
    const timeZone = "UTC";

    const started = await startLibraryLesson({
      input: { studySessionId: session.id, timeZone },
      lessonId: lesson.id,
    });

    const runId = started.status === "started" ? started.run.runId : "";
    const input = { lessonId: lesson.id, runId, timeZone };

    await expect(completeLibraryLessonAction(input)).rejects.toMatchObject({
      digest: expect.stringContaining(`/pt/learn/${lesson.id}?session=${session.id}`),
    });

    await expect(
      completeLibraryLessonAction({ ...input, supportsTimelineDates: true }),
    ).resolves.toStrictEqual({ status: "incomplete" });

    await expect(
      checkLessonStep({
        input: {
          answer: {
            answer: {
              kind: "timeline",
              placements: [
                { id: "moon", year: 1969 },
                { id: "cleo", year: -51 },
              ],
            },
            kind: "activity",
          },
          durationMs: 5000,
          runId,
          timeZone,
        },
        stepId: steps[0]!.id,
      }),
    ).resolves.toMatchObject({ status: "checked" });

    await expect(completeLibraryLessonAction(input)).resolves.toStrictEqual({
      status: "incomplete",
    });
  });
});
