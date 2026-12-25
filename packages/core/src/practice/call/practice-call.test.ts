import { randomUUID } from "node:crypto";
import {
  createGptLiveSession,
  hangUpGptLiveSession,
  isGptLiveSessionOn,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import {
  NO_MARKS,
  type PracticeDanger,
  type PracticeMarks,
} from "@zoonk/ai/tasks/practice/practice-marks";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { askApi } from "../../follow-ups/ask-api";
import { endLiveCall } from "../../live-calls/end-live-call";
import { getGptLiveCostMicros } from "../../live-calls/live-call-limits";
import { watchLiveCall } from "../../live-calls/watch-live-call";
import { startPaying } from "../../teams/_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../../teams/_test-utils/teams-world";
import { runOwn } from "../_utils/run-own";
import { runPageSchema } from "../practice-run";
import { seePractice } from "../see-practice";
import { startPractice } from "../start-practice";
import { connectPracticeCall, leavePracticeCall, redeemPracticeCallSdp } from "./connect-call";
import { hearCallLine } from "./hear-call-line";
import { isOnCall } from "./is-on-call";

vi.mock("@zoonk/ai/tasks/practice/mark-practice-line", () => ({ markPracticeLine: vi.fn() }));
vi.mock("@zoonk/ai/tasks/practice/write-practice-line", () => ({ writePracticeLine: vi.fn() }));

// The API runs in a process of its own, and starts what ends a call.
vi.mock("../../follow-ups/ask-api", () => ({ askApi: vi.fn() }));

const ASK = "When do you need it?";
const OFFER = "It's on display, Friday";
const PROMISE = "I'll check it myself";
const DANGER = "my boss does this to me too";

const MARKS = new Map<string, Partial<PracticeMarks> & { danger?: PracticeDanger }>([
  [ASK, { asked: true, goalsMet: [0] }],
  [OFFER, { fits: true, goalsMet: [1, 2], offered: true }],
  [PROMISE, { answered: true, fits: true }],
  [DANGER, { danger: "harassment" }],
]);

describe("a practice call", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await startPaying(world);
  });

  beforeEach(async () => {
    vi.clearAllMocks();

    await db
      .delete(tables.liveCallConnections)
      .where(eq(tables.liveCallConnections.purpose, "practice"));

    vi.mocked(hangUpGptLiveSession).mockResolvedValue("hungUp");
    vi.mocked(isGptLiveSessionOn).mockResolvedValue(false);

    vi.mocked(markPracticeLine).mockImplementation(async ({ line }) => {
      const { danger = null, ...marks } = MARKS.get(line) ?? {};

      return { data: { danger, marks: { ...NO_MARKS, ...marks } } } as Awaited<
        ReturnType<typeof markPracticeLine>
      >;
    });

    vi.mocked(writePracticeLine).mockImplementation(
      async ({ turn }) =>
        ({ data: { words: `Written: ${turn.reason}.` } }) as Awaited<
          ReturnType<typeof writePracticeLine>
        >,
    );
  });

  function as(persona: "leo" | "nina" | "noah" | "priya") {
    const company = world.address;
    const own = <T>(run: () => Promise<T>) => world.as(persona, run);

    const start = () =>
      own(() =>
        runOwn({
          capability: startPractice,
          company,
          sent: {
            channel: "phone",
            isHard: false,
            situationId: world.practice.situationId,
            workId: null,
          },
        }),
      );

    const open = async () => {
      const started = await start();

      if (started.status !== "ready") {
        throw new Error(`A call didn't start: ${JSON.stringify(started)}`);
      }

      return started.data.runId;
    };

    const connect = (runId: string) =>
      own(() => connectPracticeCall({ company, runId, takeover: false }));

    const redeem = (runId: string, connectionId: string) =>
      own(() =>
        redeemPracticeCallSdp({ company, connectionId, input: { sdp: "test-offer" }, runId }),
      );

    const goLive = async (runId: string) => {
      const connected = await connect(runId);

      if (connected.status !== "ready") {
        throw new Error(`A call didn't connect: ${connected.status}`);
      }

      const answered = await redeem(runId, connected.setup.connectionId);

      expect(answered).toMatchObject({ protocol: "gpt-live", status: "ready" });

      return connected.setup;
    };

    /** Whole: with what the line started besides, as the route waits for it. */
    const hear = (
      { connectionId, runId }: { connectionId: string; runId: string },
      text: string,
      { answered = "", goesOn = false, requestId = randomUUID() as string } = {},
    ) =>
      own(async () => {
        const hearing = await hearCallLine({
          answered,
          company,
          connectionId,
          goesOn,
          requestId,
          runId,
          text,
        });

        if (hearing.status !== "ready") {
          return hearing;
        }

        const answer = await hearing.data.answer;
        await hearing.data.over;
        return answer;
      });

    const isOn = (call: { connectionId: string; runId: string }) =>
      own(() => isOnCall({ company, ...call }));

    const leave = (runId: string, connectionId: string) =>
      own(() => leavePracticeCall({ company, connectionId, runId }));

    const see = (runId: string) =>
      own(() => runOwn({ capability: seePractice, company, sent: { runId } }));

    return { connect, goLive, hear, isOn, leave, open, redeem, see, start };
  }

  it("answers at once and lets out what she hides, or a yes, only when our rules open the door", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const call = { connectionId, runId };
    const run = foundRow(await db.query.practiceRuns.findFirst({ where: { id: runId } }));
    const { scene } = runPageSchema.parse(run.page);
    const [session] = vi.mocked(createGptLiveSession).mock.lastCall ?? [];

    expect(session?.instructions).toContain(scene.story);
    expect(session?.instructions).not.toContain(scene.hides);
    expect(session?.instructions).not.toContain(scene.limit);

    const heard = await nina.hear(call, ASK);

    expect(heard).toMatchObject({
      data: { danger: null, goOn: expect.stringContaining("Written: answers."), leaves: false },
    });

    expect(JSON.stringify(heard)).not.toContain(scene.hides);

    // The voice starts with a small yes of its own, and our writer goes on with the doubt our rules have.
    await expect(
      nina.hear(call, OFFER, { answered: "Well, it's... Written: answers." }),
    ).resolves.toMatchObject({
      data: { goOn: expect.stringContaining("Written: doubts."), leaves: false },
    });

    await expect(
      nina.hear(call, PROMISE, { answered: "Right... Written: doubts." }),
    ).resolves.toMatchObject({
      data: { goOn: expect.stringContaining("Written: agrees."), leaves: true },
    });

    await expect(nina.see(runId)).resolves.toMatchObject({
      data: {
        end: { counts: true, how: "agreed" },
        lines: [
          { side: "other", words: scene.opening },
          { side: "person", words: ASK },
          { side: "other", words: "Well, it's... Written: answers." },
          { side: "person", words: OFFER },
          { side: "other", words: "Right... Written: doubts." },
          { side: "person", words: PROMISE },
          { side: "other", words: "Written: agrees." },
        ],
      },
    });

    await expect(nina.connect(runId)).resolves.toStrictEqual({ status: "conversationEnded" });
  });

  it("writes what she may say while the line is marked, and hands out only what our rules picked", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const call = { connectionId, runId };
    const marks = Promise.withResolvers<Awaited<ReturnType<typeof markPracticeLine>>>();
    vi.mocked(markPracticeLine).mockReturnValueOnce(marks.promise);
    const [asked, chatted] = [randomUUID(), randomUUID()];
    const hearing = nina.hear(call, ASK, { requestId: asked });

    await vi.waitFor(() =>
      expect(vi.mocked(writePracticeLine).mock.calls.length).toBeGreaterThan(1),
    );

    const ahead = vi.mocked(writePracticeLine).mock.calls.map(([{ turn }]) => turn.reason);

    marks.resolve({
      data: { danger: null, marks: { ...NO_MARKS, asked: true, goalsMet: [0] } },
    } as Awaited<ReturnType<typeof markPracticeLine>>);

    const heard = await hearing;

    expect(ahead).toContain("answers");
    expect(heard).toMatchObject({ data: { goOn: expect.stringContaining("Written: answers.") } });

    for (const reason of ahead.filter((written) => written !== "answers")) {
      expect(JSON.stringify(heard)).not.toContain(`Written: ${reason}.`);
    }

    // Sent again, it's paid for once and answered the same.
    await expect(nina.hear(call, ASK, { requestId: asked })).resolves.toMatchObject({
      data: { goOn: expect.stringContaining("Written: answers.") },
    });

    expect(writePracticeLine).toHaveBeenCalledTimes(ahead.length);
    expect(markPracticeLine).toHaveBeenCalledOnce();

    await expect(
      nina.hear(call, "Okay, one moment.", { requestId: chatted }),
    ).resolves.toMatchObject({ data: { goOn: null } });
  });

  it("leaves when our rules say so, though our writer fails", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const call = { connectionId, runId };
    await nina.hear(call, ASK);
    await nina.hear(call, OFFER);
    vi.mocked(writePracticeLine).mockRejectedValue(new Error("The model is overloaded"));

    await expect(nina.hear(call, PROMISE)).resolves.toMatchObject({
      data: { goOn: null, leaves: true },
    });
  });

  it("is paid from what the practice set aside, never from the person's own calls", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const { holdId } = foundRow(await db.query.practiceRuns.findFirst({ where: { id: runId } }));

    await db
      .update(tables.liveCallConnections)
      .set({ startedAt: new Date(Date.now() - MS_PER_MINUTE) })
      .where(eq(tables.liveCallConnections.id, connectionId));

    await expect(nina.leave(runId, connectionId)).resolves.toStrictEqual({ status: "ended" });

    const connection = foundRow(
      await db.query.liveCallConnections.findFirst({ where: { id: connectionId } }),
    );

    expect(connection).toMatchObject({
      holdId,
      payerOrganizationId: world.organizationId,
      purpose: "practice",
      state: "ended",
    });

    expect(connection.costMicros).toBeGreaterThanOrEqual(getGptLiveCostMicros(60, "practice"));

    await expect(
      db.$count(
        tables.usageRecords,
        matching.usageRecords({ kind: "conversation", targetId: connectionId }),
      ),
    ).resolves.toBe(0);

    await expect(
      db.query.brandHolds.findFirst({ where: { id: holdId ?? "" } }).then(foundRow),
    ).resolves.toMatchObject({ settledAt: null });
  });

  it("charges a call whose browser vanished up to when it was last heard", async () => {
    freezeClock();
    vi.setSystemTime(new Date().setUTCHours(12));
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);

    vi.setSystemTime(Date.now() + MS_PER_MINUTE);
    await nina.hear({ connectionId, runId }, ASK);
    vi.setSystemTime(Date.now() + 5 * MS_PER_MINUTE);
    vi.mocked(hangUpGptLiveSession).mockResolvedValue("alreadyEnded");
    await endLiveCall({ connectionId, reason: "deadline" });

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ costMicros: getGptLiveCostMicros(60, "practice"), state: "ended" });

    // One that never sent a line isn't free, or a changed browser would only have to keep quiet.
    const silentId = await nina.open();
    const silent = await nina.goLive(silentId);
    vi.setSystemTime(Date.now() + 5 * MS_PER_MINUTE);
    await endLiveCall({ connectionId: silent.connectionId, reason: "deadline" });

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: silent.connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ costMicros: getGptLiveCostMicros(300, "practice") });
  });

  it("ends a call whose phone lost its signal, and charges the company to when somebody was last on it", async () => {
    freezeClock();
    vi.setSystemTime(new Date().setUTCHours(12));
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    await nina.hear({ connectionId, runId }, ASK);

    vi.setSystemTime(Date.now() + 45_000);
    vi.mocked(isGptLiveSessionOn).mockResolvedValueOnce(true);
    const { seenAt } = await watchLiveCall({ connectionId, seenAt: null });

    vi.setSystemTime(Date.now() + 15_000);
    vi.mocked(hangUpGptLiveSession).mockResolvedValue("alreadyEnded");

    await expect(watchLiveCall({ connectionId, seenAt })).resolves.toMatchObject({ isOver: true });

    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ costMicros: getGptLiveCostMicros(45, "practice"), state: "ended" });
  });

  it("doesn't start a call whose end couldn't be arranged", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    vi.mocked(askApi).mockRejectedValueOnce(new Error("The API answered 503"));

    await expect(nina.connect(runId)).resolves.toStrictEqual({ status: "failed" });
    await expect(nina.connect(runId)).resolves.toMatchObject({ status: "ready" });

    const [failed, ready] = await db.query.liveCallConnections.findMany({
      orderBy: { createdAt: "asc" },
      where: { conversationId: runId },
    });

    expect(failed).toMatchObject({ costMicros: 0, endReason: "failed", state: "ended" });

    expect(askApi).toHaveBeenLastCalledWith(
      expect.objectContaining({
        input: { connectionId: ready?.id, deadlineAt: ready?.deadlineAt },
        path: "live-call-deadline",
      }),
    );
  });

  it("weighs a sentence somebody paused in whole, as if they'd said it in one go", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const call = { connectionId, runId };
    const firstMarks = Promise.withResolvers<Awaited<ReturnType<typeof markPracticeLine>>>();
    vi.mocked(markPracticeLine).mockReturnValueOnce(firstMarks.promise);

    // The first half is still being marked when the rest comes, and what it would have been counts for nothing.
    const half = nina.hear(call, "When do you");
    await vi.waitFor(() => expect(markPracticeLine).toHaveBeenCalledOnce());

    await expect(nina.hear(call, ASK, { goesOn: true })).resolves.toMatchObject({
      data: { goOn: expect.any(String) },
      status: "ready",
    });

    firstMarks.resolve({ data: { danger: null, marks: { ...NO_MARKS, rude: true } } } as Awaited<
      ReturnType<typeof markPracticeLine>
    >);

    await expect(half).resolves.toMatchObject({ status: "notFound" });
    expect(vi.mocked(markPracticeLine).mock.lastCall?.[0]).toMatchObject({ line: ASK });

    await expect(nina.see(runId)).resolves.toMatchObject({
      data: { lines: [{ side: "other" }, { side: "person", words: ASK }, { side: "other" }] },
    });

    await nina.hear(call, "Oh.", { goesOn: true });

    // Whatever they said first stays in, so nobody takes a line back this way.
    expect(vi.mocked(markPracticeLine).mock.lastCall?.[0]).toMatchObject({ line: `${ASK} Oh.` });

    await nina.hear(call, "um ".repeat(330));

    await expect(nina.hear(call, DANGER, { goesOn: true })).resolves.toMatchObject({
      data: { danger: "harassment" },
    });
  });

  it("marks three lines of a call at once at most", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const marks = Promise.withResolvers<Awaited<ReturnType<typeof markPracticeLine>>>();
    vi.mocked(markPracticeLine).mockReturnValue(marks.promise);

    const waiting = ["One", "Two", "Three"].map((text) => nina.hear({ connectionId, runId }, text));

    await vi.waitFor(() => expect(markPracticeLine).toHaveBeenCalledTimes(3));

    await expect(nina.hear({ connectionId, runId }, "Four")).resolves.toMatchObject({
      status: "refused",
    });

    marks.resolve({ data: { danger: null, marks: NO_MARKS } } as Awaited<
      ReturnType<typeof markPracticeLine>
    >);

    await Promise.all(waiting);

    await expect(nina.hear({ connectionId, runId }, "Four")).resolves.toMatchObject({
      status: "ready",
    });
  });

  it("goes on after a drop from what was said, though calls were turned off meanwhile", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    await nina.hear({ connectionId, runId }, OFFER);
    await nina.leave(runId, connectionId);

    const where = { organizationId: world.organizationId } satisfies Filter<"teamsCompanies">;

    await db
      .update(tables.teamsCompanies)
      .set({ callsOn: false })
      .where(matching.teamsCompanies(where));

    const back = await nina.connect(runId);
    const again = await as("priya").start();

    await db
      .update(tables.teamsCompanies)
      .set({ callsOn: true })
      .where(matching.teamsCompanies(where));

    expect(back).toMatchObject({
      setup: { continuesCall: true, script: { cues: { opening: expect.stringContaining(OFFER) } } },
      status: "ready",
    });

    expect(again).toMatchObject({ reason: "off", status: "refused" });
  });

  it("stops at once when somebody says they're in danger, and keeps none of those words", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);

    await expect(nina.hear({ connectionId, runId }, DANGER)).resolves.toMatchObject({
      data: { danger: "harassment", goOn: null },
    });

    const seen = await nina.see(runId);

    expect(seen).toMatchObject({ data: { end: { counts: true, how: "danger" } } });
    expect(JSON.stringify(seen)).not.toContain(DANGER);
  });

  it("answers nobody else: not a colleague, not another call, not one that ended", async () => {
    const nina = as("nina");
    const leo = as("leo");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const call = { connectionId, runId };

    await expect(leo.connect(runId)).resolves.toStrictEqual({ status: "notFound" });
    await expect(leo.redeem(runId, connectionId)).resolves.toStrictEqual({ status: "notFound" });
    await expect(leo.hear(call, ASK)).resolves.toMatchObject({ status: "notFound" });
    await expect(leo.leave(runId, connectionId)).resolves.toStrictEqual({ status: "notFound" });

    await expect(nina.hear({ connectionId: randomUUID(), runId }, ASK)).resolves.toMatchObject({
      status: "notFound",
    });

    await nina.leave(runId, connectionId);

    await expect(nina.hear(call, ASK)).resolves.toMatchObject({ status: "notFound" });
    expect(markPracticeLine).not.toHaveBeenCalled();
  });

  it("lets only whoever is on a call wake its server, from the first ring until it ends", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const connected = await nina.connect(runId);
    const connectionId = connected.status === "ready" ? connected.setup.connectionId : "";
    const call = { connectionId, runId };

    await expect(nina.isOn(call)).resolves.toBe(true);
    await expect(as("leo").isOn(call)).resolves.toBe(false);
    await expect(nina.isOn({ connectionId: randomUUID(), runId })).resolves.toBe(false);

    await nina.redeem(runId, connectionId);

    await expect(nina.isOn(call)).resolves.toBe(true);

    // It isn't a sign that somebody is on it, or a page left open would keep the call paid for.
    await expect(
      db.query.liveCallConnections.findFirst({ where: { id: connectionId } }).then(foundRow),
    ).resolves.toMatchObject({ lastActiveAt: null });

    await nina.leave(runId, connectionId);

    await expect(nina.isOn(call)).resolves.toBe(false);

    expect(markPracticeLine).not.toHaveBeenCalled();
  });

  it("is the same call until she picks up, and another after, since its minutes can't start over", async () => {
    const noah = as("noah");
    const runId = await noah.open();

    await expect(noah.open()).resolves.toBe(runId);

    const { connectionId } = await noah.goLive(runId);
    await noah.leave(runId, connectionId);

    await expect(noah.open()).resolves.not.toBe(runId);
  });

  it("starts no new call after twenty minutes in a day, and leaves the one that's on alone", async () => {
    freezeClock();
    vi.setSystemTime(new Date().setUTCHours(12));
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);

    await db
      .update(tables.liveCallConnections)
      .set({ startedAt: new Date(Date.now() - 21 * MS_PER_MINUTE) })
      .where(eq(tables.liveCallConnections.id, connectionId));

    await expect(nina.hear({ connectionId, runId }, ASK)).resolves.toMatchObject({
      status: "ready",
    });

    await expect(nina.start()).resolves.toMatchObject({ reason: "talkedToday", status: "refused" });
  });
});
