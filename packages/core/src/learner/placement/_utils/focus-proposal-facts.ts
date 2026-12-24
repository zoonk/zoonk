import "server-only";
import { type Goal, type TransactionClient, and, jsonAt } from "@zoonk/db";
import { parsePlanChangePayload } from "../../../plans/_utils/plan-change-payload";
import { FOCUS_TEST_SOURCE } from "../../../plans/plan-change-sources";
import { type FocusTestRecord } from "../focus-test-state";
import { isSameFocus } from "../focus-test-summary";
import { type FocusPlan } from "../focus-test-view";
import { type TestSetup } from "./focus-test-setup";

type FocusFacts = Omit<FocusPlan, "proposal"> & { waitingId: string | null; due: string[] | null };

export function getProposedAreas(payload: unknown): string[] {
  return parsePlanChangePayload(payload).operations.flatMap((operation) =>
    operation.kind === "focusAreas" ? operation.areas : [],
  );
}

export async function loadFocusOwnership({
  focusAreas,
  planId,
  record,
  tx,
}: {
  focusAreas: readonly string[];
  planId: string;
  record: FocusTestRecord | null;
  tx: TransactionClient;
}): Promise<{ handPicked: boolean; canSuggest: boolean; choiceId: string | null }> {
  if (focusAreas.length === 0) {
    return { canSuggest: true, choiceId: null, handPicked: false };
  }

  const latest = await tx.orm.public.PlanChange.where((row, tools) =>
    and(
      jsonAt(tools, row.payload, ["operations"]).contains([{ kind: "focusAreas" }]),
      row.planId.eq(planId),
      row.status.eq("applied"),
    ),
  )
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
    .select("id", "payload")
    .first();

  const source = parsePlanChangePayload(latest?.payload).source;

  const offered =
    latest &&
    [FOCUS_TEST_SOURCE, "mock", "preparation"].includes(source) &&
    isSameFocus(focusAreas, getProposedAreas(latest.payload));

  const owned = isSameFocus(focusAreas, record?.focus ?? []) || offered;

  const choiceId = latest?.id ?? null;

  return {
    canSuggest: owned || record?.focusChoiceAtStart === choiceId,
    choiceId,
    handPicked: !owned,
  };
}

/**
 * The test proposes once the plan is shown, including after a test the learner started after picking a focus,
 * never what the plan already follows, and never a suggestion waiting or dismissed: a replaced one
 * may come back.
 */
export async function loadFocusProposalFacts({
  asks,
  goal,
  ownership,
  plan,
  record,
  suggested,
  tx,
}: {
  asks: boolean;
  goal: Pick<Goal, "planRevealedAt">;
  ownership?: Awaited<ReturnType<typeof loadFocusOwnership>>;
  plan: TestSetup["plan"];
  record: FocusTestRecord | null;
  suggested: string[];
  tx: TransactionClient;
}): Promise<FocusFacts> {
  const { focusAreas, id } = plan;
  const planShown = goal.planRevealedAt !== null;
  const proposes = asks && planShown;

  const { canSuggest, handPicked } =
    ownership ?? (await loadFocusOwnership({ focusAreas, planId: id, record, tx }));

  const changes = proposes
    ? await tx.orm.public.PlanChange.where((row, tools) =>
        and(jsonAt(tools, row.payload, ["source"]).eq(FOCUS_TEST_SOURCE), row.planId.eq(id)),
      )
        .select("id", "payload", "status")
        .all()
    : [];

  const waiting = changes.find((change) => change.status === "proposed");

  const statuses = new Set(
    changes
      .filter((change) => isSameFocus(getProposedAreas(change.payload), suggested))
      .map((change) => change.status),
  );

  const declined = statuses.has("declined") || statuses.has("undone");

  const due =
    proposes && !declined && !waiting && !isSameFocus(focusAreas, suggested) && canSuggest;

  return {
    declined,
    due: due ? suggested : null,
    focusAreas,
    handPicked,
    waitingId: waiting?.id ?? null,
  };
}
