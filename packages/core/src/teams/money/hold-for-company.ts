import "server-only";
import { type TransactionClient, db, eq, matching, tables } from "@zoonk/db";
import { readAiPrice } from "../../brands/billing/_utils/ai-price";
import { type HoldWork, toWorkKey } from "../../brands/billing/_utils/bill-amounts";
import { lockBill } from "../../brands/billing/_utils/lock-bill";
import { placeHolds } from "../../brands/billing/holds";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { hasLivePlan } from "../has-live-plan";
import { listTeamsBillSettings } from "./_utils/teams-bill-settings";
import { type CompanyUse, DATED_TIMES, PERSON_DAY, USE_HOLDS } from "./_utils/teams-plan";

type Settings = Awaited<ReturnType<typeof listTeamsBillSettings>>[number];

const WORK: Record<CompanyUse, HoldWork> = {
  call: "practice",
  chat: "practice",
  chatTest: "practice",
  help: "call",
  newLesson: "lesson",
};

const GIVEN_HELP = "given:";

function toWorkId(use: CompanyUse, id: string): string {
  if (use === "help") {
    return `${GIVEN_HELP}${id}`;
  }

  return WORK[use] === "practice" ? `${use}:${id}` : id;
}

/** Whether this question for help was already heard, whatever came of it. Asked under the bill's lock. */
export async function wasHelpAsked(tx: TransactionClient, id: string): Promise<boolean> {
  const workKey = toWorkKey(WORK.help, toWorkId("help", id));
  return (await tx.$count(tables.brandHolds, eq(tables.brandHolds.workKey, workKey))) > 0;
}

function hasDay(use: CompanyUse): use is keyof typeof PERSON_DAY {
  return Object.hasOwn(PERSON_DAY, use);
}

/** Under the bill's lock, so many sent at once can't pass it together. */
async function hadTheirDay(
  tx: TransactionClient,
  {
    mustStart = false,
    now,
    organizationId,
    use,
    userId,
  }: {
    mustStart?: boolean;
    now: Date;
    organizationId: string;
    use: keyof typeof PERSON_DAY;
    userId: string;
  },
): Promise<boolean> {
  const had = await tx.$count(
    tables.brandHolds,
    matching.brandHolds({
      createdAt: { gte: getUsagePeriodStarts(now).day },
      organizationId,
      userId,
      workKey: { like: `${toWorkKey(WORK[use], toWorkId(use, ""))}%` },
    }),
  );

  return had >= PERSON_DAY[use] * (mustStart ? DATED_TIMES : 1);
}

function isUseOn({ callsOn, chatsOn, helpOn }: Settings, use: CompanyUse): boolean {
  return { call: callsOn, chat: chatsOn, chatTest: chatsOn, help: helpOn, newLesson: true }[use];
}

export type SwitchedUse = "calls" | "chats" | "help";

/** For a page that shows or hides what somebody may start. The write that starts it asks `holdForCompany`. */
export async function isOn(
  organizationId: string,
  what: SwitchedUse,
  { db: client = db }: { db?: TransactionClient } = {},
): Promise<boolean> {
  const [company] = await listTeamsBillSettings(client, [organizationId]);
  const uses = { calls: "call", chats: "chat", help: "help" } as const;
  return company !== undefined && isUseOn(company, uses[what]);
}

/**
 * `off`: the company turned it off. `full`: its limit has no room. `paused`: ours has none, until its first
 * bill is paid. `unpaid`: no live plan, or it closed. `personFull`: this person had all they can today. None
 * of them ever falls back to somebody's own plan.
 */
export type CompanyHold =
  | { holdId: string; status: "held" }
  | { status: "full" | "off" | "paused" | "personFull" | "unpaid" };

/**
 * Call it in the write that starts the AI, after any lock of a person's or the company's. The hold goes with
 * every call as `holdId`. End it when the work ends: `settleHoldInWrite` for a practice, `settleHoldStep` for
 * a workflow, with `isMade` once what was asked is there, or the company pays nothing. One for help ends by itself
 * with its first call.
 *
 * `id` names the piece of work, so a retry gets the same hold: a practice's run, a lesson's writing run and
 * never the lesson, one request for help.
 */
export async function holdForCompany(
  tx: TransactionClient,
  {
    id,
    lessonId,
    mustStart,
    now = new Date(),
    onceMade = false,
    organizationId,
    started,
    userId,
    what,
  }: {
    id: string;
    lessonId?: string;
    mustStart?: boolean;
    now?: Date;
    /** A practice that's written first, which is paid once somebody can have it. */
    onceMade?: boolean;
    organizationId: string;
    /** It belongs to something already going on, which neither a switch nor the limit stops. */
    started?: boolean;
    /** Whoever asked for help, a chat or a lesson alone. Leave it out for what the company itself had written. */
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

  if (
    userId &&
    hasDay(what) &&
    (await hadTheirDay(tx, { mustStart, now, organizationId, use: what, userId }))
  ) {
    return { status: "personFull" };
  }

  const placed = await placeHolds(tx, {
    asks: [
      {
        id: toWorkId(what, id),
        micros: USE_HOLDS[what],
        onceMade: onceMade || what === "chatTest" || undefined,
        work: WORK[what],
      },
    ],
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
