import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { createPathGoals } from "../goals/create-goals";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { seenQuote } from "../plans/_test-utils/seen-quote";
import { createGoalPath } from "../plans/create-goal-plan";
import { decidePathChange } from "../plans/path/decide-path-change";
import { proposePathChange } from "../plans/path/edit-path";
import { answerProfileQuestion } from "../profile/questions/answer-profile-question";
import { saveLesson } from "../saved-lessons/save-lesson";
import { answerPathOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { settleActivityOnboardingMissions } from "./activity-onboarding-missions";
import { ONBOARDING_MISSIONS, type OnboardingMissionKey } from "./catalog";
import { getOnboardingMissions } from "./get-onboarding-missions";
import { loadOnboardingMissionsView } from "./onboarding-missions-view";
import {
  settleLearnerOnboardingMissions,
  settleOnboardingMissions,
  trackActivityMissions,
  trackFinishedMissions,
} from "./settle-onboarding-missions";

/** A learner whose `mission` lacks only `step`. */
async function oneStepShort(mission: OnboardingMissionKey, step: string) {
  const user = await userFixture();
  const done = ONBOARDING_MISSIONS[mission].filter((key) => key !== step);

  await db.insert(tables.onboardingMissions).values({ done, userId: user.id });
  mockSession(user.id);

  return user;
}

function saveLessonRecord(userId: string) {
  return db
    .insert(tables.savedLessons)
    .values({ goalId: randomUUID(), lessonId: randomUUID(), title: "Saved", userId })
    .returning()
    .then(foundRow);
}

function createLearnGoal(title: string) {
  return createPathGoals({
    goals: [{ kind: "learn", language: "en", prompt: title, title }],
    timeZone: "UTC",
  });
}

function answerWork() {
  return answerProfileQuestion({
    input: { answer: { declined: false, job: "Nurse", status: "work" }, question: "work" },
    locale: "en",
  });
}

async function readFinished() {
  const read = await getOnboardingMissions();
  return read.status === "ready" ? read.onboardingMissions?.finished : null;
}

describe("the missions a write finished", () => {
  it("names a mission once when the write settles more than once, and none when it rolled back", async () => {
    const user = await oneStepShort("studyTools", "saveLesson");

    const settledTwice = await trackFinishedMissions(async () => {
      await saveLessonRecord(user.id);
      await settleLearnerOnboardingMissions({ userId: user.id });
      await settleLearnerOnboardingMissions({ userId: user.id });
    });

    expect(settledTwice.finished).toStrictEqual(["studyTools"]);

    const rolledBack = await oneStepShort("studyTools", "saveLesson");

    const { finished } = await trackFinishedMissions(() =>
      db
        .transaction(async (tx) => {
          await tx
            .insert(tables.savedLessons)
            .values({
              goalId: randomUUID(),
              lessonId: randomUUID(),
              title: "Saved",
              userId: rolledBack.id,
            });

          await settleOnboardingMissions(tx, { userId: rolledBack.id });
          throw new Error("rolled back");
        })
        .catch((error: unknown) => error),
    );

    await expect(
      loadOnboardingMissionsView({ finished, userId: rolledBack.id }),
    ).resolves.toMatchObject({ finished: [] });
  });

  it("names Courses on the goal that started it, and nothing on the next goal", async () => {
    await oneStepShort("courses", "courseGoal");

    await expect(createLearnGoal("Byzantine history")).resolves.toMatchObject({
      onboardingMissions: { finished: ["courses"] },
      status: "created",
    });

    await expect(createLearnGoal("Roman history")).resolves.toMatchObject({
      onboardingMissions: null,
      status: "created",
    });
  });

  it("names a mission an activity finished in an earlier write of its own, such as a plan change", async () => {
    const user = await oneStepShort("studyTools", "saveLesson");

    const view = await trackActivityMissions(async () => {
      await saveLessonRecord(user.id);
      await settleLearnerOnboardingMissions({ userId: user.id });
      return settleActivityOnboardingMissions({ userId: user.id });
    });

    expect(view?.finished).toStrictEqual(["studyTools"]);
  });

  it("names Study tools on the save that finished it, and nothing when the save is sent again", async () => {
    const [user, { lesson }] = await Promise.all([
      oneStepShort("studyTools", "saveLesson"),
      playableLessonFixture({ steps: ["check"] }),
    ]);

    const goal = await goalFixture({ userId: user.id });
    const save = () => saveLesson({ goalId: goal.id, lessonId: lesson.id, saved: true });

    await expect(save()).resolves.toMatchObject({
      onboardingMissions: { finished: ["studyTools"] },
    });

    await expect(save()).resolves.toMatchObject({ onboardingMissions: { finished: [] } });
    await expect(readFinished()).resolves.toStrictEqual([]);
  });

  it("names First steps on the lesson outside a block that finished it, and nothing when it's sent again", async () => {
    const [user, { lesson }] = await Promise.all([
      oneStepShort("firstSteps", "lesson"),
      playableLessonFixture({ steps: ["explanation", "summary"] }),
    ]);

    await goalFixture({ openingLessonId: lesson.id, userId: user.id });
    const started = await startLibraryLesson({ input: { timeZone: "UTC" }, lessonId: lesson.id });

    if (started.status !== "started") {
      throw new Error(started.status);
    }

    const complete = () =>
      completeLibraryLesson({
        input: { runId: started.run.runId, timeZone: "UTC" },
        lessonId: lesson.id,
      });

    await expect(complete()).resolves.toMatchObject({
      completion: { onboardingMissions: { finished: ["firstSteps"] } },
    });

    await expect(complete()).resolves.toMatchObject({
      completion: { onboardingMissions: { finished: [] } },
    });
  });

  it("names First steps on the setup answer that personalized, and nothing on the same answer again", async () => {
    const user = await oneStepShort("firstSteps", "personalize");
    const goal = await goalFixture({ planRevealedAt: null, userId: user.id });

    const answer = () =>
      answerPathOnboardingQuestion({
        goalId: goal.id,
        input: { level: "basic", question: "level" },
      });

    const replies = await Promise.all([answer(), answer()]);

    expect(replies).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          onboardingMissions: expect.objectContaining({ finished: ["firstSteps"] }),
          status: "saved",
        }),
        expect.objectContaining({ onboardingMissions: null, status: "saved" }),
      ]),
    );

    await expect(answer()).resolves.toMatchObject({ onboardingMissions: null, status: "saved" });
  });

  it("names First steps on the About-you answer that personalized, and nothing on the same answer again", async () => {
    await oneStepShort("firstSteps", "personalize");

    await expect(answerWork()).resolves.toMatchObject({
      onboardingMissions: { finished: ["firstSteps"] },
      status: "saved",
    });

    await expect(answerWork()).resolves.toMatchObject({
      onboardingMissions: null,
      status: "saved",
    });
  });

  it("names Study tools on accepting the plan change that finished it, never on a read after", async () => {
    const [user, library] = await Promise.all([
      oneStepShort("studyTools", "editPlan"),
      planLibraryFixture({
        skills: [
          { area: "Math", lessons: 2 },
          { area: "Biology", lessons: 0, size: 2 },
        ],
      }),
    ]);

    const { goal } = await unplannedGoalFixture({ userId: user.id });
    await createGoalPath({ goalId: goal.id, graph: library.graph });
    mockSession(user.id);

    const proposal = await proposePathChange({
      goalId: goal.id,
      operations: [{ areas: ["Biology"], kind: "skipAreas" }],
      reason: "Focus on math.",
      source: "memory",
    });

    if (proposal.status !== "proposed") {
      throw new Error(`Expected a proposal, got ${proposal.status}`);
    }

    const { changeId } = proposal;

    await expect(
      decidePathChange({
        changeId,
        decision: { quote: await seenQuote(changeId), status: "applied" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({
      onboardingMissions: { finished: ["studyTools"] },
      status: "updated",
    });

    await expect(readFinished()).resolves.toStrictEqual([]);
  });
});
