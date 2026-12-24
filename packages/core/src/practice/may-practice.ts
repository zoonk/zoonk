import { type TeamsActor } from "../teams/access/teams-actor";
import { refuse } from "../teams/access/teams-answer";
import { holdForCompany } from "../teams/money/hold-for-company";
import { VISITOR_CLIENT } from "../teams/try/visitor";
import { claimVisitorChat } from "../teams/try/visitor-budget";
import { claimFreePractice } from "./_utils/claim-free-practice";
import { type InPractice } from "./_utils/close-run";
import { type PracticeRun } from "./practice-run";

/** What the page says for each: `off`, `full`, `noPlan`. */
const REASONS = { full: "full", off: "off", personFull: "full", unpaid: "noPlan" } as const;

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
