import { type TransactionClient } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getUsagePeriodStarts } from "../entitlements/_utils/usage-periods";
import { type TeamsActor } from "../teams/access/teams-actor";
import { refuse } from "../teams/access/teams-answer";
import { holdForCompany } from "../teams/money/hold-for-company";
import { VISITOR_CLIENT } from "../teams/try/visitor";
import { claimVisitorChat } from "../teams/try/visitor-budget";
import { claimFreePractice } from "./_utils/claim-free-practice";
import { type InPractice } from "./_utils/close-run";
import { type PracticeRun } from "./practice-run";

/** What the page says for each: `off`, `full`, `noPlan`, `talkedToday`. */
const REASONS = { full: "full", off: "off", personFull: "full", unpaid: "noPlan" } as const;

/** So nobody's day, or a script, empties their company's month. It never touches a call that's on. */
const TALK_MINUTES_A_DAY = 20;

async function hasTalkedEnough(
  tx: TransactionClient,
  { now, organizationId, userId }: { now: Date; organizationId: string; userId: string },
): Promise<boolean> {
  const calls = await tx.liveCallConnection.findMany({
    select: { endedAt: true, startedAt: true },
    where: {
      OR: [{ payerOrganizationId: organizationId }, { payerOrganizationId: null }],
      purpose: "practice",
      startedAt: { gte: getUsagePeriodStarts(now).day },
      userId,
    },
  });

  const talkedMs = calls.reduce(
    (total, { endedAt, startedAt }) =>
      total + (startedAt ? (endedAt ?? now).getTime() - startedAt.getTime() : 0),
    0,
  );

  return talkedMs >= TALK_MINUTES_A_DAY * MS_PER_MINUTE;
}

/**
 * Sets the company's money aside for a run, in the write that starts it, or refuses. It's asked once: whoever is in
 * one finishes it, whatever the company turns off meanwhile. With a colleague it costs nothing, so it always may.
 */
export async function payForRun({
  actor,
  db,
  now,
  run,
  tx,
}: Pick<InPractice, "db" | "now" | "tx"> & { actor: TeamsActor; run: PracticeRun }): Promise<void> {
  const { channel, id, workId } = run;

  if (channel === "colleague") {
    return;
  }

  const { clientId, organizationId, role, userId } = actor;

  // Whoever tries it has no company to pay: it's ours, by the day.
  if (clientId === VISITOR_CLIENT) {
    if (channel !== "chat" || !(await claimVisitorChat(tx, { now, organizationId, userId }))) {
      refuse(REASONS.full);
    }

    return;
  }

  if (channel === "phone" && (await hasTalkedEnough(tx, { now, organizationId, userId }))) {
    refuse("talkedToday");
  }

  const work = workId ? await db.teamsWork.findFirst({ where: { id: workId } }) : null;

  const held = await holdForCompany(tx, {
    id,
    // Only while it still waits: once practiced, another go fits the limit like anything else.
    mustStart: Boolean(work?.dueOn && !work.practicedOn && !work.doneOn),
    now,
    organizationId,
    what: channel === "phone" ? "call" : "chat",
  });

  if (held.status === "held") {
    await db.practiceRun.updateMany({ data: { holdId: held.holdId }, where: { id } });
    return;
  }

  const isFree =
    held.status === "unpaid" &&
    role === "owns" &&
    (await claimFreePractice(tx, { organizationId, userId }));

  if (!isFree) {
    refuse(REASONS[held.status]);
  }
}
