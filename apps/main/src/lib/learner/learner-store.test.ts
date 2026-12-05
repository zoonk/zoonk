import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  answerFor,
  loadStore,
  seedFor,
  settle,
  stubPage,
  stubSummaryReads,
  summaryOf,
} from "./_test-utils/learner-page";

const SEED_WAIT_MS = 10_000;

function heldLearner(store: { getLearnerSummaryState: () => { status: string } }) {
  return store.getLearnerSummaryState();
}

describe("learner store identity", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("takes the page's seed over a read sent before the page was asked for", async () => {
    stubPage({ seeded: false });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();

    expect(reads).toHaveLength(1);

    store.mergeLearnerSummarySeed(seedFor(summaryOf("second")));
    reads[0]?.resolve(answerFor(summaryOf("first")));
    await settle();

    expect(store.getLearnerSummaryState()).toMatchObject({
      status: "ready",
      summary: { identity: { userId: "second" } },
    });
  });

  it("holds the learner its read finds, not a late seed rendered for another", async () => {
    stubPage({ seeded: true });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();

    expect(reads).toHaveLength(0);

    vi.advanceTimersByTime(SEED_WAIT_MS);

    expect(reads).toHaveLength(1);

    store.mergeLearnerSummarySeed(seedFor(summaryOf("first")));
    reads[0]?.resolve(answerFor(summaryOf("second")));
    await settle();

    expect(store.getLearnerSummaryState()).toMatchObject({
      status: "ready",
      summary: { identity: { userId: "second" } },
    });
  });

  it("never lets a read sent before a late seed's check win after that check answered", async () => {
    const { page } = stubPage({ seeded: false });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();

    page.seeded = true;
    store.ensureLearnerSummary();
    vi.advanceTimersByTime(SEED_WAIT_MS);

    expect(reads).toHaveLength(2);

    store.mergeLearnerSummarySeed(seedFor(summaryOf("second")));
    reads[1]?.resolve(answerFor(summaryOf("second")));
    await settle();
    reads[0]?.resolve(answerFor(summaryOf("first")));
    await settle();

    expect(heldLearner(store)).toMatchObject({
      status: "ready",
      summary: { identity: { userId: "second" } },
    });
  });

  it("asks again instead of taking a late seed when the check failed", async () => {
    stubPage({ seeded: true });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();
    vi.advanceTimersByTime(SEED_WAIT_MS);
    reads[0]?.reject(new Error("offline"));
    await settle();

    expect(heldLearner(store)).toStrictEqual({ status: "failed" });

    store.mergeLearnerSummarySeed(seedFor(summaryOf("first")));

    expect(heldLearner(store)).toStrictEqual({ status: "failed" });
    expect(reads).toHaveLength(2);

    reads[1]?.resolve(answerFor(summaryOf("first")));
    await settle();

    expect(heldLearner(store)).toMatchObject({
      status: "ready",
      summary: { identity: { userId: "first" } },
    });
  });

  it("reads again after a goal switch whose answer a session check made stale", async () => {
    stubPage({ seeded: false });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();
    reads[0]?.resolve(answerFor(summaryOf("first", "old-goal")));
    await settle();

    const generation = store.getLearnerGeneration();
    store.mergeLearnerSummarySeed({ status: "visitor" });
    reads[1]?.resolve(answerFor(summaryOf("first", "old-goal")));
    await settle();

    store.mergeLearnerSummary({ generation, summary: summaryOf("first", "new-goal") });

    expect(reads).toHaveLength(3);

    reads[2]?.resolve(answerFor(summaryOf("first", "new-goal")));
    await settle();

    expect(heldLearner(store)).toMatchObject({
      status: "ready",
      summary: { activeGoalId: "new-goal" },
    });
  });
});

async function holdFirst() {
  stubPage({ seeded: false });
  const reads = stubSummaryReads();
  const store = await loadStore();

  store.ensureLearnerSummary();
  reads[0]?.resolve(answerFor(summaryOf("first")));
  await settle();

  return { reads, store };
}

function answerOf(check: () => Promise<boolean>) {
  const answer = vi.fn();
  void check().then(answer);
  return answer;
}

/** A visitor the browser knows as no one, then signed in as a guest: its check is still out. */
async function signInAsGuest() {
  const { setHint } = stubPage({ seeded: false });
  const reads = stubSummaryReads();
  const store = await loadStore();

  setHint("0");
  store.ensureLearnerSummary();
  setHint("1");
  store.noteSignIn();

  return { reads, store };
}

describe("learner a tap was made for", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for a check of who holds the session, then is still the learner when it finds them again", async () => {
    const { reads, store } = await holdFirst();
    const stillHere = store.learnerStaying();

    store.mergeLearnerSummarySeed(seedFor(summaryOf("second")));
    const answer = answerOf(stillHere);
    await settle();

    expect(answer).not.toHaveBeenCalled();

    reads[1]?.resolve(answerFor(summaryOf("first")));
    await settle();

    expect(answer).toHaveBeenCalledWith(true);
  });

  it.each([
    { answer: answerFor(summaryOf("second")), found: "another account" },
    { answer: { readAt: Date.now(), status: "visitor" as const }, found: "no one signed in" },
  ])("is someone else once a check still out when it's asked finds $found", async ({ answer }) => {
    const { reads, store } = await holdFirst();
    const stillHere = store.learnerStaying();

    store.mergeLearnerSummarySeed(seedFor(summaryOf("second")));
    const asked = stillHere();
    reads[1]?.resolve(answer);

    await expect(asked).resolves.toBe(false);
  });

  it("is still the learner held before a check that couldn't answer", async () => {
    const { reads, store } = await holdFirst();
    const stillHere = store.learnerStaying();

    store.mergeLearnerSummarySeed(seedFor(summaryOf("second")));
    reads[1]?.reject(new Error("offline"));

    await expect(stillHere()).resolves.toBe(true);
  });

  it("is whoever the browser learns holds the session when no one was known at the tap", async () => {
    stubPage({ seeded: true });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();
    const stillHere = store.learnerStaying();

    vi.advanceTimersByTime(SEED_WAIT_MS);
    const answer = answerOf(stillHere);
    await settle();

    expect(answer).not.toHaveBeenCalled();

    reads[0]?.resolve(answerFor(summaryOf("first")));
    await settle();

    expect(store.getLearnerGeneration()).toBe(1);
    expect(answer).toHaveBeenCalledWith(true);
  });

  it("follows the newest check when a newer one replaced the read out at the tap", async () => {
    const { page } = stubPage({ seeded: false });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();
    page.seeded = true;
    store.ensureLearnerSummary();
    const stillHere = store.learnerStaying("first");

    const answer = answerOf(stillHere);
    vi.advanceTimersByTime(SEED_WAIT_MS);
    reads[1]?.resolve(answerFor(summaryOf("first")));
    await settle();

    expect(answer).toHaveBeenCalledWith(true);
  });

  it("has left once the browser learns no one holds the session, when no one was known at the tap", async () => {
    stubPage({ seeded: true });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();
    const stillHere = store.learnerStaying();

    vi.advanceTimersByTime(SEED_WAIT_MS);
    reads[0]?.resolve({ readAt: Date.now(), status: "visitor" });

    await expect(stillHere()).resolves.toBe(false);
  });

  it("is someone else once the browser learns another holds the session than the page was drawn for", async () => {
    stubPage({ seeded: true });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();
    const stillHere = store.learnerStaying("first");

    vi.advanceTimersByTime(SEED_WAIT_MS);
    reads[0]?.resolve(answerFor(summaryOf("second")));

    await expect(stillHere()).resolves.toBe(false);
  });

  it("is the guest a visitor's tap just signed in as, once the check that sign-in sent names them", async () => {
    const { reads, store } = await signInAsGuest();
    const asked = store.learnerStaying("guest")();
    reads[0]?.resolve(answerFor(summaryOf("guest")));

    await expect(asked).resolves.toBe(true);
  });

  it("is the guest a visitor's tap just signed in as, though the check that sign-in sent failed", async () => {
    const { reads, store } = await signInAsGuest();
    reads[0]?.reject(new Error("503"));
    await settle();

    expect(store.getLearnerSummaryState()).toStrictEqual({ status: "visitor" });
    await expect(store.learnerStaying("guest")()).resolves.toBe(true);
  });

  it("has left once a later read finds no one signed in, though the guest's own check failed", async () => {
    const { reads, store } = await signInAsGuest();
    reads[0]?.reject(new Error("503"));
    await settle();
    store.ensureLearnerSummary();
    reads[1]?.resolve({ readAt: Date.now(), status: "visitor" });
    await settle();

    await expect(store.learnerStaying("guest")()).resolves.toBe(false);
  });

  it("is the learner the page was drawn for while the browser knows no one yet", async () => {
    stubPage({ seeded: true });
    stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();

    await expect(store.learnerStaying("first")()).resolves.toBe(true);
  });
});

const SERVER_READ_AT = Date.UTC(2026, 9, 14, 23, 50);

function summaryReadAt({ nextChangeAt, readAt }: { nextChangeAt: number; readAt: number }) {
  return { ...summaryOf("first"), nextChangeAt, readAt };
}

async function showLearner({
  deviceAhead,
  nextChangeAt,
}: {
  deviceAhead: number;
  nextChangeAt: number;
}) {
  vi.setSystemTime(SERVER_READ_AT + deviceAhead);
  stubPage({ seeded: false });
  const reads = stubSummaryReads();
  const store = await loadStore();

  store.subscribeToLearnerSummary(vi.fn());
  store.ensureLearnerSummary();

  reads[0]?.resolve(answerFor(summaryReadAt({ nextChangeAt, readAt: SERVER_READ_AT })));

  await settle();

  return { reads, store };
}

describe("learner store timing", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    { clock: "ahead", deviceAhead: 15 * MS_PER_MINUTE },
    { clock: "behind", deviceAhead: -15 * MS_PER_MINUTE },
  ])(
    "reads the summary again at its next change by the server's clock, a device's $clock",
    async ({ deviceAhead }) => {
      const { reads, store } = await showLearner({
        deviceAhead,
        nextChangeAt: SERVER_READ_AT + 10 * MS_PER_MINUTE,
      });

      store.ensureLearnerSummary();
      vi.advanceTimersByTime(10 * MS_PER_MINUTE - 1);

      expect(reads).toHaveLength(1);

      vi.advanceTimersByTime(1);

      expect(reads).toHaveLength(2);
    },
  );

  it("keeps the next change's time when a page hands back the same summary", async () => {
    const nextChangeAt = SERVER_READ_AT + 2 * MS_PER_MINUTE;
    const { reads, store } = await showLearner({ deviceAhead: 0, nextChangeAt });

    vi.advanceTimersByTime(90 * 1000);

    store.mergeLearnerSummarySeed(seedFor(summaryReadAt({ nextChangeAt, readAt: SERVER_READ_AT })));

    vi.advanceTimersByTime(30 * 1000 - 1);

    expect(reads).toHaveLength(1);

    vi.advanceTimersByTime(1);

    expect(reads).toHaveLength(2);
  });

  it("asks again at most once a minute when the server's answer is already due", async () => {
    const { reads } = await showLearner({ deviceAhead: 0, nextChangeAt: SERVER_READ_AT - 1 });

    vi.advanceTimersByTime(MS_PER_MINUTE - 1);

    expect(reads).toHaveLength(1);

    vi.advanceTimersByTime(1);

    expect(reads).toHaveLength(2);

    reads[1]?.resolve(
      answerFor(
        summaryReadAt({ nextChangeAt: SERVER_READ_AT, readAt: SERVER_READ_AT + MS_PER_MINUTE }),
      ),
    );

    await settle();

    vi.advanceTimersByTime(MS_PER_MINUTE - 1);

    expect(reads).toHaveLength(2);

    vi.advanceTimersByTime(1);

    expect(reads).toHaveLength(3);
  });
});

describe("summary read again after a write", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sends a read after the write even when one sent before it is still out, once for several writes", async () => {
    stubPage({ seeded: false });
    const reads = stubSummaryReads();
    const store = await loadStore();

    store.ensureLearnerSummary();
    store.readLearnerSummaryAgain();
    store.readLearnerSummaryAgain();

    expect(reads).toHaveLength(1);

    reads[0]?.resolve(answerFor(summaryOf("first")));
    await settle();

    expect(reads).toHaveLength(2);

    const saved = summaryOf("first");
    reads[1]?.resolve(answerFor({ ...saved, places: { ...saved.places, savedLessons: true } }));
    await settle();

    expect(reads).toHaveLength(2);

    expect(store.getLearnerSummaryState()).toMatchObject({
      status: "ready",
      summary: { places: { savedLessons: true } },
    });
  });
});
