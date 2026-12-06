import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { SESSION_NOW, SESSION_TODAY } from "./_test-utils/session-goal";
import { getStudyBlockSkipOffer } from "./get-study-block-skip-offer";

async function studyDay(goalAttrs: Omit<Parameters<typeof goalFixture>[0], "userId"> = {}) {
  const user = await userFixture();
  const goal = await goalFixture({ timezone: "UTC", ...goalAttrs, userId: user.id });

  const session = await studySessionFixture({
    goalId: goal.id,
    localDate: SESSION_TODAY,
    userId: user.id,
  });

  mockSession(user.id);
  return { goal, session, user };
}

describe(getStudyBlockSkipOffer, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("returns the saved target and revision to its owner while the day is open", async () => {
    const [{ goal, session, user }, other] = await Promise.all([studyDay(), userFixture()]);
    const skipRevision = randomUUID();
    const patternId = randomUUID();

    const block = await studySessionBlockFixture({
      kind: "practice",
      payload: { patternId, skipRevision },
      sessionId: session.id,
    });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toMatchObject({
      block: { id: block.id, kind: "practice", patternId, skip: "offer", skipRevision },
      goalId: goal.id,
      localDate: SESSION_TODAY,
    });

    mockSession(other.id);

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toBeNull();

    mockSession(null);

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toBeNull();

    mockSession(user.id);
    await prisma.studySession.update({ data: { endedAt: SESSION_NOW }, where: { id: session.id } });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toBeNull();
  });

  it("stops offering skip to an answered checkpoint", async () => {
    const [{ session, user }, skill] = await Promise.all([studyDay(), skillFixture()]);
    const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

    const block = await studySessionBlockFixture({
      kind: "checkpoint",
      payload: {
        checkpoint: { kind: "weekly", mock: false, passMark: 1, phase: 0, timeLimitMinutes: null },
        itemIds: [item.id],
      },
      sessionId: session.id,
      status: "active",
    });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toMatchObject({
      block: { skip: "offer" },
    });

    await attemptFixture({
      itemId: item.id,
      skillId: skill.id,
      studySessionId: session.id,
      userId: user.id,
    });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toBeNull();
  });

  it("does not offer skip for a phase call missing its entitlement", async () => {
    const { session } = await studyDay({ kind: "language" });

    const block = await studySessionBlockFixture({
      kind: "checkpoint",
      payload: {
        checkpoint: { kind: "boss", mock: false, passMark: 1, phase: 0, timeLimitMinutes: null },
      },
      sessionId: session.id,
    });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toBeNull();
  });

  it("does not offer skip for unadmitted writing removed from the exam notice", async () => {
    const exam = await examBlueprintFixture();
    const { session } = await studyDay({ examBlueprintId: exam.id, kind: "exam" });

    const block = await studySessionBlockFixture({
      kind: "produce",
      payload: { writing: { admissionId: null, draft: null, taskKey: "removed", unit: "answer" } },
      sessionId: session.id,
    });

    await expect(getStudyBlockSkipOffer(block.id)).resolves.toBeNull();
  });
});
