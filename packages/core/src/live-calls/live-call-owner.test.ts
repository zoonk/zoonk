import { createGeminiLiveSession } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-session";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { type EntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { connectLiveCall } from "./connect-live-call";
import { leaveLiveCall } from "./leave-live-call";
import { type LiveCallOwner, type OwnedCall } from "./live-call-owner";
import { GOODBYE_MS, getLiveCallTiming } from "./live-call-timing";
import { redeemLiveCallSdp } from "./redeem-live-call-sdp";

const TIMING = getLiveCallTiming({ checkInMs: 40_000, goodbyeMs: 90_000, hintMs: 20_000 });

const CUES = {
  checkIn: "Ask",
  goodbye: "Leave",
  lastReply: "Answer and leave",
  opening: "Complain",
  typedReply: "They typed: ",
};

const WRAP_UP = { goodbyeMs: GOODBYE_MS, roundMs: null };

/** A call no language conversation is behind, whose owner keeps whether it's open. */
async function ownedCall(call: Partial<OwnedCall> = {}) {
  const user = await userFixture();
  const viewer: EntitlementViewer = { isGuest: false, tier: "free", userId: user.id };
  const row = { isOpen: true };
  const wentLive = vi.fn<LiveCallOwner["onLive"]>(async () => {});

  const owner: LiveCallOwner = {
    id: crypto.randomUUID(),
    load: async () => ({
      afterItsTime: "startsOver",
      beforeStart: async () => null,
      getScript: async () => ({ cues: CUES, timing: TIMING, wrapUp: WRAP_UP }),
      isOpen: row.isOpen,
      minutes: 2,
      prepareBrief: async () => () => ({
        instructions: "You're a customer whose order came broken.",
        opening: CUES.opening,
        pace: "conversation",
        spoken: { language: "en", region: "GB" },
      }),
      refuse: () => null,
      subject: {},
      ...call,
    }),
    onLive: wentLive,
    purpose: "language",
  };

  onTestFinished(async () => {
    await db
      .delete(tables.liveCallConnections)
      .where(eq(tables.liveCallConnections.userId, user.id));
  });

  const connect = () => connectLiveCall({ owner, scheduleDeadline: async () => null, viewer });

  const goLive = async () => {
    const reserved = await connect();

    if (reserved.status !== "ready") {
      throw new Error(`Expected a reservation, got ${reserved.status}`);
    }

    const { connectionId } = reserved.setup;
    const input = { sdp: "test-offer" };
    const answer = await redeemLiveCallSdp({ connectionId, input, owner, viewer });

    expect(answer.status).toBe("ready");

    return reserved.setup;
  };

  const leave = (connectionId: string) =>
    leaveLiveCall({ connectionId, ownerId: owner.id, userId: user.id });

  return { connect, goLive, leave, row, user, wentLive };
}

function advance(seconds: number) {
  vi.setSystemTime(new Date(Date.now() + seconds * MS_PER_SECOND));
}

describe("a live call that isn't a language conversation", () => {
  beforeEach(() => {
    freezeClock();
    vi.setSystemTime(new Date("2031-01-02T12:00:00Z"));
  });

  it("plays its owner's character on its owner's timing, and is paid for the time it was on", async () => {
    const { goLive, leave, user, wentLive } = await ownedCall();
    const setup = await goLive();

    expect(setup.script).toStrictEqual({ cues: CUES, timing: TIMING, wrapUp: WRAP_UP });

    expect(vi.mocked(createGeminiLiveSession).mock.lastCall?.[0]).toMatchObject({
      instructions: "You're a customer whose order came broken.",
      voice: { language: "en-GB" },
    });

    expect(wentLive).toHaveBeenCalledOnce();

    advance(50);

    await expect(leave(setup.connectionId)).resolves.toStrictEqual({ status: "ended" });

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "conversation", userId: user.id } }),
    ).resolves.toMatchObject([{ seconds: 50 }]);
  });

  it("goes on after a drop with what was left of its time, then is over when its owner says so", async () => {
    const { connect, goLive, leave } = await ownedCall({ afterItsTime: "ends" });
    const first = await goLive();
    advance(50);
    await leave(first.connectionId);

    const second = await goLive();

    expect(second).toMatchObject({ continuesCall: true, talkSeconds: 70 });

    advance(80);
    await leave(second.connectionId);

    await expect(connect()).resolves.toStrictEqual({ status: "conversationEnded" });
  });

  it("can't be called back once its owner closed it, though time was left", async () => {
    const { connect, goLive, leave, row } = await ownedCall();
    const { connectionId } = await goLive();
    advance(20);
    row.isOpen = false;
    await leave(connectionId);

    await expect(connect()).resolves.toStrictEqual({ status: "conversationEnded" });
  });
});
