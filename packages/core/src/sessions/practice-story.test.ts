import { found, prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { mistakeShowing, pickInMistake } from "../_test-utils/shown-choice";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import {
  SESSION_NOW,
  daysAgo,
  dueSkillFixture,
  sessionGoalFixture,
} from "./_test-utils/session-goal";
import { toBlockPayload } from "./block-payload";
import { getStudyBlockStory } from "./get-study-block-story";

describe("a mistakes practice block's story", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("reads the same opening from the finish and from the story read", async () => {
    const user = await userFixture();
    const fixture = await sessionGoalFixture({ fightsDone: true, lessons: 2, userId: user.id });
    const [firstSkill] = fixture.skills;

    const mistake = await mistakeFixture({
      createdAt: daysAgo(1),
      itemId: fixture.items[3]?.id,
      skillId: fixture.skills[1]?.id,
      userId: user.id,
    });

    assert(fixture.planItems[0]);

    await Promise.all([
      found(
        prisma.orm.public.PlanItem.where({ id: fixture.planItems[0].id }).updateAll({
          status: "done",
        }),
      ),
      dueSkillFixture({ skillId: firstSkill?.id ?? "", userId: user.id }),
    ]);

    mockSession(user.id);
    const record = await studySessionFixture({ goalId: fixture.goal.id, userId: user.id });

    const { id: blockId } = await studySessionBlockFixture({
      kind: "practice",
      payload: toBlockPayload({ mistakeIds: [mistake.id] }),
      sessionId: record.id,
      status: "active",
    });

    const answer = await answerMistakePractice({
      input: {
        answer: await pickInMistake({ mistakeId: mistake.id }),
        durationMs: 2000,
        itemId: mistake.itemId ?? "",
        run: { answerIds: [], blockId },
        showing: await mistakeShowing(mistake.id),
        timeZone: "UTC",
      },
      mistakeId: mistake.id,
    });

    if (answer.status !== "ready") {
      throw new Error("The original must be answered");
    }

    const finished = await finishMistakePractice({
      answerIds: [answer.feedback.answerId],
      blockId,
      ended: true,
      timeZone: "UTC",
    });

    if (finished.status !== "ready") {
      throw new Error("Notebook practice must count");
    }

    const read = await getStudyBlockStory({ blockId, sessionId: record.id });

    if (read.status !== "ready") {
      throw new Error(`Expected the story read, got ${read.status}`);
    }

    expect(finished.result.story.beats[0]).toMatchObject({
      brainPower: 2,
      correct: 1,
      kind: "done",
      mistakesFixed: 1,
      total: 1,
    });

    expect(read.story).toStrictEqual(finished.result.story);
  });
});
