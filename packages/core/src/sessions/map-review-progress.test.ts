import { prisma } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { finishStudyBlock } from "./finish-study-block";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

describe("finishing a mind map review", () => {
  it("counts the review as a lesson finished that day, as every finished activity is", async () => {
    const [user, chapter] = await Promise.all([userFixture(), libraryChapterFixture()]);
    const startedAt = new Date(Date.now() - FIVE_MINUTES_MS);

    const session = await studySessionFixture({ startedAt, status: "active", userId: user.id });

    const block = await studySessionBlockFixture({
      kind: "review",
      payload: { maps: [{ chapterId: chapter.id, lessonId: null }] },
      position: 0,
      sessionId: session.id,
      startedAt,
      status: "active",
    });

    mockSession(user.id);

    await finishStudyBlock({
      blockId: block.id,
      input: { timeZone: "UTC" },
      sessionId: session.id,
      showsMapReview: true,
    });

    await expect(
      prisma.dailyProgress.findFirstOrThrow({ where: { userId: user.id } }),
    ).resolves.toMatchObject({
      interactiveCompleted: 1,
      lessonsCompleted: 1,
      timeSpentSeconds: expect.any(Number),
    });

    await expect(
      prisma.learningEvent.findFirstOrThrow({
        where: { lessonKind: "mapReview", userId: user.id },
      }),
    ).resolves.toMatchObject({ endedAt: expect.any(Date), kind: "review" });
  });
});
