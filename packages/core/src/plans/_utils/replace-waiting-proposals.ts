import "server-only";
import { type TransactionClient, and } from "@zoonk/db";
import { type PlanOperation } from "../plan-contract";
import { getChangeLevers, replacesProposal } from "./change-levers";
import { type PlanChangeSource, parsePlanChangePayload } from "./plan-change-payload";

const APPLIED_LEVERS = ["phaseDates"];

type ProposalReplacement = {
  applied: boolean;
  except?: string | null;
  operations: readonly PlanOperation[];
  source: PlanChangeSource;
};

function getReplacedProposalIds({
  waiting,
  replacement,
}: {
  waiting: readonly { id: string; payload: unknown }[];
  replacement: ProposalReplacement;
}): string[] {
  const newer = new Set([
    ...[...getChangeLevers(replacement)].filter(
      (lever) => replacement.applied || !lever.startsWith("deepen:"),
    ),
    ...(replacement.applied ? APPLIED_LEVERS : []),
  ]);

  return waiting.flatMap((change) => {
    const payload = parsePlanChangePayload(change.payload);
    const levers = getChangeLevers({ operations: payload.operations, source: payload.source });

    return change.id !== replacement.except && replacesProposal({ newer, waiting: levers })
      ? [change.id]
      : [];
  });
}

export async function replaceWaitingProposals({
  applied,
  except = null,
  operations,
  planId,
  source,
  tx,
}: {
  applied: boolean;
  except?: string | null;
  operations: readonly PlanOperation[];
  planId: string;
  source: PlanChangeSource;
  tx: TransactionClient;
}): Promise<string[]> {
  const waiting = await tx.orm.public.PlanChange.where({ planId, status: "proposed" })
    .with((query) => except && query.where((row) => row.id.neq(except)))
    .select("id", "payload")
    .all();

  const replaced = getReplacedProposalIds({
    replacement: { applied, except, operations, source },
    waiting,
  });

  if (replaced.length > 0) {
    await tx.orm.public.PlanChange.where((row) =>
      and(row.id.in(replaced), row.status.eq("proposed")),
    ).updateAndCount({ status: "replaced" });
  }

  return replaced;
}
