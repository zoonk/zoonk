import { type PracticeRun, type TransactionClient, eq, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { type TeamsActor } from "../teams/access/teams-actor";
import { refuse } from "../teams/access/teams-answer";
import { readDayStart } from "../teams/money/_utils/read-day-start";
import { holdForCompany } from "../teams/money/hold-for-company";
import { VISITOR_CLIENT } from "../teams/try/visitor";
import { claimVisitorChat } from "../teams/try/visitor-budget";
import { claimFreePractice } from "./_utils/claim-free-practice";
import { type InPractice } from "./_utils/close-run";
import { HOLD_REASONS } from "./_utils/hold-reasons";

/** So nobody's day, or a script, empties their company's month. It never touches a call that's on. */
const TALK_MINUTES_A_DAY = 20;

async function hasTalkedEnough(
  tx: TransactionClient,
  { now, organizationId, userId }: { now: Date; organizationId: string; userId: string },
): Promise<boolean> {
  const calls = await tx.query.liveCallConnections.findMany({
    columns: { endedAt: true, startedAt: true },
    where: {
      OR: [{ payerOrganizationId: organizationId }, { payerOrganizationId: { isNull: true } }],
      purpose: "practice",
      startedAt: { gte: await readDayStart(tx, { now, organizationId }) },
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
 * Asked once, in the write that starts the run: whoever is in one finishes it, whatever the company turns off
 * meanwhile. With a colleague it costs nothing, so it always may.
 */
export async function payForRun({
  actor,
  db,
  now,
  onceMade,
  run,
  tx,
}: Pick<InPractice, "db" | "now" | "tx"> & {
  actor: TeamsActor;
  /** It's written first, and `payOnceMade` says when it's there. */
  onceMade?: boolean;
  run: PracticeRun;
}): Promise<void> {
  const { channel, id, workId } = run;

  if (channel === "colleague") {
    return;
  }

  const { clientId, organizationId, role, userId } = actor;

  if (clientId === VISITOR_CLIENT) {
    if (channel !== "chat" || !(await claimVisitorChat(tx, { now, organizationId, userId }))) {
      refuse(HOLD_REASONS.full);
    }

    return;
  }

  if (channel === "phone" && (await hasTalkedEnough(tx, { now, organizationId, userId }))) {
    refuse("talkedToday");
  }

  const work = workId ? await db.query.teamsWorks.findFirst({ where: { id: workId } }) : null;

  const held = await holdForCompany(tx, {
    id,
    // Only while it still waits: once practiced, another go fits the limit like anything else.
    mustStart: Boolean(work?.dueOn && !work.practicedOn && !work.doneOn),
    now,
    onceMade,
    organizationId,
    userId,
    what: channel === "phone" ? "call" : "chat",
  });

  if (held.status === "held") {
    await db
      .update(tables.practiceRuns)
      .set({ holdId: held.holdId })
      .where(eq(tables.practiceRuns.id, id));

    return;
  }

  const isFree =
    held.status === "unpaid" &&
    role === "owns" &&
    (await claimFreePractice(tx, { organizationId, userId }));

  if (!isFree) {
    refuse(HOLD_REASONS[held.status]);
  }
}
