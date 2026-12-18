import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { vi } from "vitest";
import { type LearnerSummaryResponse } from "../learner-summary-response";

const SIGNED_IN_AT = Date.now() - MS_PER_DAY;

export function summaryOf(userId: string, activeGoalId: string | null = null): LearnerSummary {
  const now = Date.now();

  return {
    account: { email: `${userId}@zoonk.test`, image: null, name: userId },
    activeGoalId,
    analytics: { disabled: false, goal: null, plan: "free", shareUsageData: null, username: null },
    buddy: {
      beltColor: "white",
      energy: null,
      glasses: "round",
      kind: "zu",
      name: null,
      studiedToday: false,
    },
    day: null,
    goals: [],
    homeCountry: null,
    identity: {
      expiresAt: SIGNED_IN_AT + 2 * MS_PER_DAY,
      isAnonymous: false,
      signedInAt: SIGNED_IN_AT,
      userId,
    },
    level: null,
    missions: null,
    next: null,
    nextChangeAt: now + MS_PER_DAY,
    places: {
      certificates: false,
      exam: false,
      lessons: false,
      mindMaps: false,
      readyMistakes: 0,
      speaking: false,
    },
    readAt: now,
    soundsEnabled: true,
    tier: "free",
    timeZone: null,
    waitingGoals: [],
  };
}

export function answerFor(
  summary: LearnerSummary,
): Extract<LearnerSummaryResponse, { status: "ready" }> {
  return { status: "ready", summary };
}

export function seedFor(summary: LearnerSummary) {
  return { status: "ready", summary } as const;
}

export function stubSummaryReads() {
  const reads: PromiseWithResolvers<LearnerSummaryResponse>[] = [];

  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      const read = Promise.withResolvers<LearnerSummaryResponse>();
      reads.push(read);
      return read.promise.then((body) => ({ json: async () => body, ok: true, status: 200 }));
    }),
  );

  return reads;
}

export async function settle() {
  await new Promise((resolve) => {
    setImmediate(resolve);
  });
}

export function stubPage({ seeded }: { seeded: boolean }) {
  const page = { seeded };

  const browser = {
    addEventListener: vi.fn(),
    cookie: "zoonk-signed-in=1",
    documentElement: { toggleAttribute: vi.fn() },
    querySelector: () => (page.seeded ? {} : null),
    visibilityState: "visible",
  };

  vi.stubGlobal("document", browser);

  vi.stubGlobal(
    "BroadcastChannel",
    class {
      addEventListener = vi.fn();
      postMessage = vi.fn();
    },
  );

  return {
    page,
    setHint: (value: string | null) => {
      browser.cookie = value === null ? "" : `zoonk-signed-in=${value}`;
    },
  };
}

export async function loadStore() {
  vi.resetModules();
  return import("../learner-store");
}
