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
import { hearCallLine, openCallDoor } from "./hear-call-line";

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

    const hear = (
      { connectionId, runId }: { connectionId: string; runId: string },
      text: string,
      { answered = "", goesOn = false, requestId = randomUUID() as string } = {},
    ) =>
      own(() => hearCallLine({ answered, company, connectionId, goesOn, requestId, runId, text }));

    const openDoor = (
      { connectionId, runId }: { connectionId: string; runId: string },
      requestId: string,
      started: string,
    ) => own(() => openCallDoor({ company, connectionId, requestId, runId, started }));

    const leave = (runId: string, connectionId: string) =>
      own(() => leavePracticeCall({ company, connectionId, runId }));

    const see = (runId: string) =>
      own(() => runOwn({ capability: seePractice, company, sent: { runId } }));

    return { connect, goLive, hear, leave, open, openDoor, redeem, see, start };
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

    const asked = randomUUID();
    const heard = await nina.hear(call, ASK, { requestId: asked });

    expect(heard).toMatchObject({ data: { danger: null, leaves: false, opensDoor: true } });
    expect(JSON.stringify(heard)).not.toContain(scene.hides);

    const door = await nina.openDoor(call, asked, "Well, it's...");

    expect(door).toMatchObject({ data: { note: expect.stringContaining("Written: answers.") } });
    await expect(nina.openDoor(call, asked, "Well, it's...")).resolves.toStrictEqual(door);
    expect(writePracticeLine).toHaveBeenCalledOnce();

    const [offered, promised] = [randomUUID(), randomUUID()];

    // The voice starts with a small yes of its own, and our writer goes on with the doubt our rules have.
    await expect(nina.hear(call, OFFER, { requestId: offered })).resolves.toMatchObject({
      data: { leaves: false, opensDoor: true },
    });

    await expect(nina.openDoor(call, offered, "Right...")).resolves.toMatchObject({
      data: { note: expect.stringContaining("Written: doubts.") },
    });

    await expect(
      nina.hear(call, PROMISE, { answered: "Right... Written: doubts.", requestId: promised }),
    ).resolves.toMatchObject({ data: { leaves: true, opensDoor: true } });

    await expect(nina.openDoor(call, promised, "Friday...")).resolves.toMatchObject({
      data: { note: expect.stringContaining("Written: agrees.") },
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
          { side: "other", words: "Friday... Written: agrees." },
        ],
      },
    });

    await expect(nina.connect(runId)).resolves.toStrictEqual({ status: "conversationEnded" });
  });

  it("writes what's behind a door once, and nothing for a door our rules kept shut", async () => {
    const nina = as("nina");
    const runId = await nina.open();
    const { connectionId } = await nina.goLive(runId);
    const call = { connectionId, runId };
    const [asked, chatted] = [randomUUID(), randomUUID()];
    await nina.hear(call, ASK, { requestId: asked });

    const both = await Promise.all([
      nina.openDoor(call, asked, "Well..."),
      nina.openDoor(call, asked, "Well..."),
    ]);

    expect(both.filter(({ status }) => status === "ready").length).toBeGreaterThan(0);
    expect(writePracticeLine).toHaveBeenCalledOnce();

    await nina.hear(call, "Okay, one moment.", { requestId: chatted });

    await expect(nina.openDoor(call, chatted, "Friday?")).resolves.toMatchObject({
      status: "notFound",
    });

    await expect(
      nina.openDoor({ connectionId: randomUUID(), runId }, asked, "Well..."),
    ).resolves.toMatchObject({ status: "notFound" });

    expect(writePracticeLine).toHaveBeenCalledOnce();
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
    const [start, rest] = ["When do you", "need it?"];

    await nina.hear(call, start);

    await expect(
      nina.hear(call, rest, { answered: "When do", goesOn: true }),
    ).resolves.toMatchObject({ data: { opensDoor: true }, status: "ready" });

    expect(vi.mocked(markPracticeLine).mock.lastCall?.[0]).toMatchObject({ line: ASK });

    const seen = await nina.see(runId);

    expect(seen).toMatchObject({
      data: { lines: [{ side: "other" }, { side: "person", words: ASK }] },
    });

    await nina.hear(call, "Oh.", { answered: "Well...", goesOn: true });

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

    const more = await Promise.all([
      nina.hear({ connectionId, runId }, "Four"),
      nina.hear({ connectionId, runId }, "and more", { goesOn: true }),
    ]);

    expect(more.map(({ status }) => status)).toStrictEqual(["refused", "refused"]);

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
      data: { danger: "harassment", opensDoor: false },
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
