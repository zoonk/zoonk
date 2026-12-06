import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { STUDY_SESSION_INCLUDE } from "../_utils/study-session-access";
import { toBlockPayload } from "../block-payload";
import { getDayMissions } from "./get-day-missions";

async function readMissions(sessionId: string) {
  return getDayMissions({
    session: await prisma.studySession.findUniqueOrThrow({
      include: STUDY_SESSION_INCLUDE,
      where: { id: sessionId },
    }),
    timeZone: "UTC",
  });
}

describe("what a mission still asks", () => {
  it("names a chapter's next lesson and counts the minutes its unfinished lessons take", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const lessons = await Promise.all([
      libraryLessonFixture({ estimatedMinutes: 5 }),
      libraryLessonFixture({ estimatedMinutes: 6 }),
    ]);

    const session = await studySessionFixture({
      goalId: goal.id,
      missions: {
        picks: [
          {
            anchor: { lessonIds: lessons.map((lesson) => lesson.id) },
            detail: { chapterTitle: "Porcentagem", title: "Porcentagem e descontos" },
            kind: "finishChapter",
            total: 2,
          },
        ],
        version: 1,
      },
      userId: user.id,
    });

    const [first] = await Promise.all([
      studySessionBlockFixture({
        estimatedMinutes: 5,
        lessonId: lessons[0]?.id,
        payload: toBlockPayload({ title: "Porcentagem e descontos" }),
        position: 0,
        sessionId: session.id,
      }),
      studySessionBlockFixture({
        estimatedMinutes: 6,
        lessonId: lessons[1]?.id,
        payload: toBlockPayload({ title: "Juros simples" }),
        position: 1,
        sessionId: session.id,
      }),
    ]);

    await expect(readMissions(session.id)).resolves.toMatchObject([
      { detail: { chapterTitle: "Porcentagem", title: "Porcentagem e descontos" }, minutes: 11 },
    ]);

    await prisma.studySessionBlock.update({
      data: { completedAt: new Date(), status: "completed" },
      where: { id: first?.id },
    });

    await expect(readMissions(session.id)).resolves.toMatchObject([
      { detail: { chapterTitle: "Porcentagem", title: "Juros simples" }, done: 1, minutes: 6 },
    ]);

    await prisma.studySessionBlock.updateMany({
      data: { completedAt: new Date(), status: "completed" },
      where: { sessionId: session.id },
    });

    const [done] = await readMissions(session.id);

    expect(done).toMatchObject({ done: 2, status: "done" });
    expect(done).not.toHaveProperty("minutes");
  });

  it("counts only the lesson a new-lesson mission asks for, not every lesson that could be it", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });

    const session = await studySessionFixture({
      goalId: goal.id,
      missions: {
        picks: [{ anchor: { blockKind: "learn" }, kind: "somethingNew", total: 1 }],
        version: 1,
      },
      userId: user.id,
    });

    await Promise.all(
      [7, 6, 6].map((estimatedMinutes, position) =>
        studySessionBlockFixture({
          estimatedMinutes,
          payload: toBlockPayload({ title: `Lesson ${position + 1}` }),
          position,
          sessionId: session.id,
        }),
      ),
    );

    await expect(readMissions(session.id)).resolves.toMatchObject([
      { detail: { title: "Lesson 1" }, kind: "somethingNew", minutes: 7 },
    ]);
  });
});
