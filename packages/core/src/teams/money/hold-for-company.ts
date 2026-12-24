import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { type HoldWork } from "../../brands/billing/_utils/bill-amounts";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { placeHolds } from "../../brands/billing/holds";
import { hasLivePlan } from "../has-live-plan";
import { listTeamsBillSettings } from "./_utils/teams-bill-settings";
import { type CompanyUse, USE_HOLDS } from "./_utils/teams-plan";

type Settings = Awaited<ReturnType<typeof listTeamsBillSettings>>[number];

const WORK: Record<CompanyUse, HoldWork> = {
  call: "practice",
  chat: "practice",
  chatTest: "practice",
  help: "call",
  newLesson: "lesson",
};

/** A practice says in its key whether it was by phone, which its charges copy. */
function toWorkId(use: CompanyUse, id: string): string {
  return WORK[use] === "practice" ? `${use}:${id}` : id;
}

function isUseOn({ callsOn, chatsOn, helpOn }: Settings, use: CompanyUse): boolean {
  return { call: callsOn, chat: chatsOn, chatTest: chatsOn, help: helpOn, newLesson: true }[use];
}

export type SwitchedUse = "calls" | "chats" | "help";

/** For a page that shows or hides what somebody may start. The write that starts it asks `holdForCompany`. */
export async function isOn(
  organizationId: string,
  what: SwitchedUse,
  { db = prisma }: { db?: TransactionClient } = {},
): Promise<boolean> {
  const [company] = await listTeamsBillSettings(db, [organizationId]);
  const uses = { calls: "call", chats: "chat", help: "help" } as const;
  return company !== undefined && isUseOn(company, uses[what]);
}

/**
 * `off`: the company turned it off. `full`: its limit has no room. `unpaid`: no live plan, or it closed.
 * `personFull`: this person started all the new lessons they can today. None of them ever falls back to somebody's
 * own plan.
 */
export type CompanyHold =
  | { holdId: string; status: "held" }
  | { status: "full" | "off" | "personFull" | "unpaid" };

/**
 * Sets a company's money aside for AI about to start, in the write that starts it, or says why it can't. The hold
 * goes with every call as `holdId`. End it when the work ends: `settleHoldInWrite` for a practice,
 * `settleHoldStep` for a workflow. One for help ends by itself with its first call.
 *
 * `id` names the piece of work, so a retry gets the same hold: a practice's run, a lesson's writing run and never
 * the lesson, one request for help. Call it after any lock of a person's or the company's.
 */
export async function holdForCompany(
  tx: TransactionClient,
  {
    id,
    lessonId,
    mustStart,
    now = new Date(),
    organizationId,
    started,
    userId,
    what,
  }: {
    id: string;
    lessonId?: string;
    /** A law or a date asks for it. */
    mustStart?: boolean;
    now?: Date;
    organizationId: string;
    /** It belongs to something already going on, which neither a switch nor the limit stops. */
    started?: boolean;
    /** Whoever asked for a lesson alone. Leave it out for what the company itself had written. */
    userId?: string;
    what: CompanyUse;
  },
): Promise<CompanyHold> {
  await lockBill(tx, organizationId);
  const [company] = await listTeamsBillSettings(tx, [organizationId]);

  if (!company || readAiPrice() === null) {
    return { status: "unpaid" };
  }

  if (!started && !isUseOn(company, what)) {
    return { status: "off" };
  }

  if (!started && !(await hasLivePlan(organizationId, { db: tx, now }))) {
    return { status: "unpaid" };
  }

  const placed = await placeHolds(tx, {
    asks: [{ id: toWorkId(what, id), micros: USE_HOLDS[what], work: WORK[what] }],
    lessonId,
    mustStart,
    now,
    organizationId,
    started,
    userId,
  });

  if (placed.status !== "held") {
    return placed;
  }

  const [holdId] = placed.ids;
  return holdId ? { holdId, status: "held" } : { status: "unpaid" };
}
