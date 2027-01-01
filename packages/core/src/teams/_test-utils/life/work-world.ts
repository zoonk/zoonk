import { randomUUID } from "node:crypto";
import { type TransactionClient, db } from "@zoonk/db";
import { TEST_AI_PRICE } from "@zoonk/testing/fixtures/subscriptions";
import { inTurn } from "../../../_utils/in-turn";
import { savePaidCall } from "../../../ai-calls/save-call";
import { type AiCallRow } from "../../../ai-calls/write-ai-calls";
import { giveBackUnused, settleHold } from "../../../brands/billing/charges";
import { placeHolds } from "../../../brands/billing/holds";
import { holdForCompany } from "../../money/hold-for-company";
import { wasTriedEnough } from "../../money/tried-enough";
import { holdCourse } from "../../writing/hold-writing";

/**
 * What a company's AI does. All but a call and a chat are there at the end or not at all: a lesson, a chapter's map, a
 * course's plan, a conversation somebody described (`script`), and the test of one (`test`).
 */
export type Kind = "call" | "chat" | "lesson" | "map" | "outline" | "script" | "test";

const MAP_MICROS = 500_000;

type Asked = { about: string; kind: Kind; organizationId: string };
type Held = { holdId: string | null; status: string };

const toHeld = (held: { holdId?: string | null; status: string }): Held => ({
  holdId: held.holdId ?? null,
  status: held.status,
});

/** The same lesson or test, asked for again after it failed. */
async function askAgain(tx: TransactionClient, { about, kind, organizationId }: Asked) {
  const isTest = kind === "test";
  const named = isTest ? `chatTest:${about}` : about;
  const work = isTest ? "practice" : "lesson";
  const now = new Date();

  if (await wasTriedEnough(tx, { about: named, now, organizationId, work })) {
    return { holdId: null, status: "tooMany" };
  }

  return toHeld(
    await holdForCompany(tx, {
      id: `${about}:${randomUUID()}`,
      now,
      organizationId,
      what: isTest ? "chatTest" : "newLesson",
    }),
  );
}

async function askForPlan(tx: TransactionClient, { about, organizationId }: Asked): Promise<Held> {
  const held = await holdCourse(tx, {
    courseId: about,
    now: new Date(),
    payer: { kind: "company", organizationId },
    requestId: randomUUID(),
  });

  const said = { limitFull: "full", noPlan: "unpaid" };

  return held.status === "limitFull" || held.status === "noPlan"
    ? { holdId: null, status: said[held.status] }
    : toHeld(held);
}

async function askForMap(tx: TransactionClient, { organizationId }: Asked): Promise<Held> {
  const id = randomUUID();
  const asks = [{ id, micros: MAP_MICROS, work: "map" as const }];
  const placed = await placeHolds(tx, { asks, now: new Date(), organizationId });

  return {
    holdId: placed.status === "held" ? (placed.ids[0] ?? null) : null,
    status: placed.status,
  };
}

const askFor =
  (what: "call" | "chat", { onceMade }: { onceMade: boolean }) =>
  async (tx: TransactionClient, { organizationId }: Asked): Promise<Held> =>
    toHeld(await holdForCompany(tx, { id: randomUUID(), onceMade, organizationId, what }));

const ASK: Record<Kind, (tx: TransactionClient, asked: Asked) => Promise<Held>> = {
  call: askFor("call", { onceMade: false }),
  chat: askFor("chat", { onceMade: false }),
  lesson: askAgain,
  map: askForMap,
  outline: askForPlan,
  script: askFor("chat", { onceMade: true }),
  test: askAgain,
};

const CENTS_IN_DOLLAR = 100;
/** So the cents we charge for it never round down to less. */
const HAIR = 1e-6;

/** A call that comes to so many cents by the plan's own rate. */
const toRow = (cents: number): AiCallRow => ({
  contentScope: "private",
  costUsd: (cents + HAIR) / CENTS_IN_DOLLAR / TEST_AI_PRICE,
  failed: false,
  latencyMs: 1,
  model: "test/model",
  promptVersion: "1",
  provider: "test",
  requestedModel: "test/model",
  runId: randomUUID(),
  task: "lesson-writer",
});

/** What the runs that do a company's AI do with its money. */
export function makeWorks(organizationId: string) {
  const ids = new Map<string, string>();

  return {
    askFor: (kind: Kind, about: string): Promise<Held> => {
      const id = ids.get(`${kind} ${about}`) ?? randomUUID();
      ids.set(`${kind} ${about}`, id);
      return db.transaction((tx) => ASK[kind](tx, { about: id, kind, organizationId }));
    },
    /** Each says so once, or twice when the step that does died after it. */
    end: (holdId: string, { isMade, isTwice }: { isMade: boolean; isTwice: boolean }) =>
      inTurn(isTwice ? [1, 2] : [1], () => settleHold(holdId, { isMade })),
    /** Another run was writing that lesson already, so this one never did anything. */
    giveBack: giveBackUnused,
    /** One of its calls, as our own books have it too. */
    spendOn: (holdId: string, cents: number) => savePaidCall({ holdId, row: toRow(cents) }),
  };
}
