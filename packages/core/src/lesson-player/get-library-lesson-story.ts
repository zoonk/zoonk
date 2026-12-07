import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { readFinishedChapter } from "../mind-maps/finished-chapters";
import { withLiveAwards } from "../sessions/_utils/completion-story";
import { completionStorySchema } from "../sessions/completion-story-contract";
import { getStudyBlockStory } from "../sessions/get-study-block-story";
import { basicStory, doneBeat, storyFactsSchema } from "../sessions/story-facts";
import { getSession } from "../users/get-session";
import { findLessonRun } from "./_utils/lesson-runs";

export async function getLibraryLessonStory({
  lessonId,
  runId,
}: {
  lessonId: string;
  runId: string;
}) {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" as const };
  }

  if (!isUuid(lessonId) || !isUuid(runId)) {
    return { status: "notFound" as const };
  }

  const userId = session.user.id;
  const run = await findLessonRun({ lessonId, runId, userId });

  if (!run?.endedAt) {
    return { status: "notFound" as const };
  }

  const content = isJsonObject(run.contentIds) ? run.contentIds : {};
  const { studySessionBlockId, studySessionId } = content;

  if (typeof studySessionBlockId === "string" && typeof studySessionId === "string") {
    return getStudyBlockStory({ blockId: studySessionBlockId, sessionId: studySessionId });
  }

  const stored = completionStorySchema.safeParse(content.story).data;

  if (!stored && storyFactsSchema.safeParse(content.storyFacts).success) {
    return { status: "notFound" as const };
  }

  const chapter = stored ? null : await readFinishedChapter(run.contentIds);

  const story =
    stored ??
    basicStory({
      chapter,
      completionId: run.id,
      opening: doneBeat({
        brainPower: run.brainPower,
        completionId: run.id,
        correct: run.correctAnswers,
        seconds: run.seconds,
        taskKind: "learn",
        total: run.correctAnswers + run.incorrectAnswers,
      }),
    });

  const lesson = await prisma.lesson.findUnique({
    select: { targetLanguage: true },
    where: { id: lessonId },
  });

  return {
    status: "ready" as const,
    story: await inLearnerScript(
      await withLiveAwards({ completedAt: run.endedAt, story, userId }),
      { language: lesson?.targetLanguage ?? null, userId },
    ),
  };
}
