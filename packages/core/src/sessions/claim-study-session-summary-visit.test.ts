import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { sessionGoalFixture } from "./_test-utils/session-goal";
import { claimStudySessionSummaryVisit } from "./claim-study-session-summary-visit";
import { getStudySessionSummary } from "./get-study-session-summary";
import { startStudyBlock } from "./start-study-block";
import { recordStudySessionStop } from "./stop-study-session";

const FIRST_DAY = new Date("2026-11-19T00:00:00Z");
const NEXT_DAY = new Date("2026-11-20T00:00:00Z");

function claim(sessionId: string, visitId = randomUUID()) {
  return claimStudySessionSummaryVisit({ input: { visitId }, sessionId });
}

async function finishedSession(attrs: Parameters<typeof studySessionFixture>[0]) {
  const session = await studySessionFixture({ status: "completed", ...attrs });
  await studySessionBlockFixture({ sessionId: session.id, status: "completed" });
  return session;
}

describe(claimStudySessionSummaryVisit, () => {
  it("elects one visit across goals on the same local day and replays the winning visit", async () => {
    const user = await userFixture();

    const goals = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ userId: user.id }),
    ]);

    const sessions = await Promise.all(
      goals.map((goal) =>
        finishedSession({ goalId: goal.id, localDate: FIRST_DAY, userId: user.id }),
      ),
    );

    const visits = sessions.map(({ id }) => ({ sessionId: id, visitId: randomUUID() }));
    mockSession(user.id);

    const results = await Promise.all(
      visits.map(({ sessionId, visitId }) => claim(sessionId, visitId)),
    );

    expect(results).toContainEqual({ first: true, status: "ready" });
    expect(results).toContainEqual({ first: false, status: "ready" });

    const winner = await prisma.studySummaryVisit.findUniqueOrThrow({
      where: { userDate: { localDate: FIRST_DAY, userId: user.id } },
    });

    await expect(
      Promise.all(visits.map(({ sessionId, visitId }) => claim(sessionId, visitId))),
    ).resolves.toStrictEqual(
      visits.map(({ visitId }) => ({ first: visitId === winner.visitId, status: "ready" })),
    );

    const next = await finishedSession({ localDate: NEXT_DAY, userId: user.id });

    await expect(claim(next.id)).resolves.toStrictEqual({ first: true, status: "ready" });
  });

  it("keeps the finished summary available while extra work waits and claims the day once", async () => {
    const user = await userFixture();
    const { goal } = await sessionGoalFixture({ userId: user.id });

    const snapshot = {
      brainPower: 100,
      energy: 40,
      preparation: null,
      progress: 0,
      skillStates: {},
    };

    const session = await finishedSession({
      endSnapshot: snapshot,
      endedAt: new Date(),
      goalId: goal.id,
      startSnapshot: snapshot,
      userId: user.id,
    });

    mockSession(user.id);

    const before = await getStudySessionSummary({ input: {}, sessionId: session.id });
    const extra = await studySessionBlockFixture({ sessionId: session.id });
    await prisma.studySession.update({ data: { status: "active" }, where: { id: session.id } });

    const after = await getStudySessionSummary({ input: {}, sessionId: session.id });

    expect(after).toMatchObject({ status: "ready", summary: { finished: true, status: "active" } });

    expect(after.status === "ready" && after.summary.energy).toStrictEqual(
      before.status === "ready" && before.summary.energy,
    );

    const visitId = randomUUID();

    await expect(claim(session.id, visitId)).resolves.toStrictEqual({
      first: true,
      status: "ready",
    });

    await expect(claim(session.id, visitId)).resolves.toStrictEqual({
      first: true,
      status: "ready",
    });

    await expect(claim(session.id)).resolves.toStrictEqual({ first: false, status: "ready" });
    await expect(prisma.studySummaryVisit.count({ where: { userId: user.id } })).resolves.toBe(1);

    await recordStudySessionStop({ input: {}, sessionId: session.id });

    await expect(
      claimStudySessionSummaryVisit({
        input: { kind: "stopped", visitId: randomUUID() },
        sessionId: session.id,
      }),
    ).resolves.toStrictEqual({ first: true, status: "ready" });

    await expect(
      claimStudySessionSummaryVisit({
        input: { kind: "finished", visitId: randomUUID() },
        sessionId: session.id,
      }),
    ).resolves.toStrictEqual({ first: false, status: "ready" });

    await expect(
      prisma.studySessionBlock.findUnique({ where: { id: extra.id } }),
    ).resolves.toMatchObject({ status: "pending" });
  });

  it("elects one visit per stop and one finished visit after resuming", async () => {
    const user = await userFixture();
    const session = await studySessionFixture({ status: "active", userId: user.id });
    const block = await studySessionBlockFixture({ sessionId: session.id });
    mockSession(user.id);

    await expect(claim(session.id)).resolves.toStrictEqual({ status: "summaryNotReady" });

    const stop = () =>
      recordStudySessionStop({ input: { timeZone: "UTC" }, sessionId: session.id });

    const resume = () =>
      startStudyBlock({ blockId: block.id, input: { timeZone: "UTC" }, sessionId: session.id });

    const claimStop = (visitId = randomUUID()) =>
      claimStudySessionSummaryVisit({ input: { kind: "stopped", visitId }, sessionId: session.id });

    await stop();

    const visits = [randomUUID(), randomUUID()];
    const outcomes = await Promise.all(visits.map((visitId) => claimStop(visitId)));

    const winner =
      visits[outcomes.findIndex((outcome) => outcome.status === "ready" && outcome.first)];

    expect(outcomes).toContainEqual({ first: true, status: "ready" });
    expect(outcomes).toContainEqual({ first: false, status: "ready" });
    expect(winner).toBeDefined();
    await expect(claimStop(winner)).resolves.toStrictEqual({ first: true, status: "ready" });
    await expect(claim(session.id)).resolves.toStrictEqual({ first: false, status: "ready" });

    await expect(resume()).resolves.toMatchObject({ status: "ready" });
    await expect(claimStop()).resolves.toStrictEqual({ status: "summaryNotReady" });

    await stop();

    await expect(claimStop()).resolves.toStrictEqual({ first: true, status: "ready" });

    await stop();

    await expect(claimStop()).resolves.toStrictEqual({ first: false, status: "ready" });
    await expect(resume()).resolves.toMatchObject({ status: "ready" });

    await prisma.studySessionBlock.update({
      data: { brainPower: 100, status: "completed" },
      where: { id: block.id },
    });

    await expect(claimStop()).resolves.toStrictEqual({ status: "summaryNotReady" });

    const finished = await Promise.all([claim(session.id), claim(session.id)]);

    expect(finished).toContainEqual({ first: true, status: "ready" });
    expect(finished).toContainEqual({ first: false, status: "ready" });
    await expect(claim(session.id)).resolves.toStrictEqual({ first: false, status: "ready" });
  });

  it("accepts a nonempty queue that was skipped before starting", async () => {
    const user = await userFixture();
    const session = await studySessionFixture({ userId: user.id });
    const visitId = randomUUID();
    mockSession(user.id);

    await expect(claim(session.id, visitId)).resolves.toStrictEqual({ status: "summaryNotReady" });

    await studySessionBlockFixture({ sessionId: session.id, status: "skipped" });

    await expect(claim(session.id, visitId)).resolves.toStrictEqual({
      first: true,
      status: "ready",
    });

    await studySessionBlockFixture({ sessionId: session.id });

    await expect(claim(session.id, visitId)).resolves.toStrictEqual({
      first: true,
      status: "ready",
    });
  });

  it("requires an owned session before recording a visit", async () => {
    const [owner, stranger] = await Promise.all([userFixture(), userFixture()]);
    const session = await finishedSession({ userId: owner.id });

    mockSession(null);

    await expect(claim(session.id)).resolves.toStrictEqual({ status: "unauthorized" });

    mockSession(stranger.id);

    await expect(claim(session.id)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(owner.id);

    await expect(claim(session.id)).resolves.toStrictEqual({ first: true, status: "ready" });
  });
});
