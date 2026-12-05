import { WEEKLY_TRICKSTER_QUESTIONS } from "@zoonk/core/checkpoints/checkpoint-rules";
import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { reachLanguageCheckpointFixture } from "@zoonk/testing/fixtures/language";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { createLanguageLearner } from "./language-learner";
import { saveMissions } from "./study-day";

export async function createLanguageChallenge({
  nextLessonTodo = false,
  plus = false,
}: {
  nextLessonTodo?: boolean;
  plus?: boolean;
}) {
  const learner = await createLanguageLearner({ withSubscription: plus });

  const [{ checkpoint: boss, nextItem, nextLesson }, session] = await Promise.all([
    reachLanguageCheckpointFixture({ ...learner, nextLessonTodo }),
    studySessionFixture({ goalId: learner.goal.id, userId: learner.user.id }),
  ]);

  const block = await studySessionBlockFixture({
    kind: "checkpoint",
    payload: {
      checkpoint: {
        kind: "boss",
        mock: false,
        passMark: 0,
        phase: 1,
        rematch: false,
        timeLimitMinutes: null,
      },
      planItemId: boss.id,
    },
    position: 0,
    sessionId: session.id,
  });

  const nextBlock = nextLessonTodo
    ? await studySessionBlockFixture({
        kind: "learn",
        lessonId: nextLesson.id,
        payload: { planItemId: nextItem.id, title: nextLesson.title },
        position: 1,
        sessionId: session.id,
      })
    : null;

  if (nextBlock) {
    await saveMissions(session.id, [
      { anchor: { blockKind: "learn" }, kind: "somethingNew", total: 1 },
    ]);
  }

  return { ...learner, block, boss, nextBlock, nextLesson };
}

export async function createWeeklyConversation() {
  const learner = await createLanguageLearner({ withSubscription: true });
  const { arriving, checkpoints, goal, items, plan, user } = learner;
  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
  const tricksterDay = session.localDate.getUTCDay() === 0 ? -1 : 1;
  const position = items.length + checkpoints.length;

  const [conversation, trickster] = await Promise.all([
    planItemFixture({
      facts: {
        minutes: 6,
        parts: { checkpoint: 0, practice: 0, unwritten: 0, written: 6 },
        schemaVersion: 1,
        skillIds: [],
        weeklyActivity: "conversation",
      },
      kind: "checkpoint",
      planId: plan.id,
      position,
      scheduledFor: session.localDate,
    }),
    planItemFixture({
      facts: {
        minutes: 8,
        parts: { checkpoint: 8, practice: 0, unwritten: 0, written: 0 },
        schemaVersion: 1,
        skillIds: [],
        weeklyActivity: "trickster",
      },
      kind: "checkpoint",
      planId: plan.id,
      position: position + 1,
      scheduledFor: new Date(session.localDate.getTime() + tricksterDay * MS_PER_DAY),
    }),
    prisma.goal.update({ data: { timezone: "UTC" }, where: { id: goal.id } }),
    prisma.planItem.updateMany({
      data: { status: "done" },
      where: { chapterId: arriving.id, kind: "lesson", planId: plan.id },
    }),
  ]);

  const block = await studySessionBlockFixture({
    estimatedMinutes: 6,
    kind: "checkpoint",
    payload: {
      checkpoint: {
        call: true,
        kind: "weekly",
        mock: false,
        passMark: 0,
        phase: null,
        rematch: false,
        timeLimitMinutes: null,
        weeklyActivity: "conversation",
      },
      planItemId: conversation.id,
    },
    sessionId: session.id,
  });

  return { block, conversation, questions: WEEKLY_TRICKSTER_QUESTIONS, trickster, user };
}
