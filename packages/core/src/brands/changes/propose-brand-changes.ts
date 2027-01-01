import "server-only";
import { BRAND_PROPOSE_SCOPE, BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { type CompanyAuthor, getCompanyEditor } from "../../companies/get-company-editor";
import {
  type ContentFixView,
  describePreparedFix,
} from "../../content-fixes/_utils/content-fix-view";
import { openLessonsProposal } from "../../teams/proposals/propose";
import { type BrandRefusal } from "../_utils/brand-actor";
import { logBrandChange } from "./_utils/log-change";
import { lacksPlanForTool } from "./_utils/plan-needed";
import {
  type SubmitRefusal,
  prepareChanges,
  readChanges,
  readUndo,
  submitChanges,
} from "./_utils/submit-changes";
import { getReviewUrl } from "./review-url";

type PlanNeeded = { status: "subscriptionNeeded" };
type Refusal = BrandRefusal | PlanNeeded | SubmitRefusal;

type ProposeResult = Refusal | { batchId: string; reviewUrl: string; status: "proposed" };

type CheckResult = Refusal | { fixes: CheckedFix[]; status: "checked" };

type CheckedFix = Pick<ContentFixView, "changes" | "effects" | "reason" | "unit" | "unitId">;

async function propose(
  { action, organizationId }: { action: "propose" | "undo"; organizationId?: string },
  read: (actor: CompanyAuthor) => ReturnType<typeof readUndo> | ReturnType<typeof readChanges>,
): Promise<ProposeResult> {
  const actor = await getCompanyEditor({
    organizationId,
    role: "member",
    toolScope: BRAND_PROPOSE_SCOPE,
  });

  if (actor.status !== "ready") {
    return actor;
  }

  const submission = await read(actor);

  const result =
    "status" in submission
      ? submission
      : await submitChanges<PlanNeeded>(actor, submission, async (fixes) =>
          (await lacksPlanForTool(
            actor,
            fixes.map(({ fix }) => fix),
          ))
            ? { status: "subscriptionNeeded" }
            : null,
        );

  const batchId = result.status === "stored" ? result.batchId : null;
  logBrandChange({ action, actor, batchId, outcome: result.status });

  if (result.status !== "stored") {
    return result;
  }

  if (actor.product === "teams") {
    await openLessonsProposal({ batchId: result.batchId, caller: actor });
  }

  return {
    batchId: result.batchId,
    reviewUrl: getReviewUrl({ ...actor, batchId: result.batchId }),
    status: "proposed",
  };
}

/**
 * Stores changes for an admin to approve with a passkey. Nothing on the company's page or in its
 * lessons changes until then.
 */
export function proposeBrandChanges({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<ProposeResult> {
  return propose({ action: "propose", organizationId }, (actor) => readChanges(actor, input));
}

/** Proposes putting back what an applied change, or everything a batch applied, replaced. */
export function proposeBrandUndo({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<ProposeResult> {
  return propose({ action: "undo", organizationId }, (actor) => readUndo(actor, input));
}

/** What the changes would do, storing nothing. */
export async function checkBrandChanges({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<CheckResult> {
  const actor = await getCompanyEditor({
    organizationId,
    role: "member",
    toolScope: BRAND_READ_SCOPE,
  });

  if (actor.status !== "ready") {
    return actor;
  }

  const submission = readChanges(actor, input);

  if ("status" in submission) {
    return submission;
  }

  const prepared = await prepareChanges(actor, submission);

  if (
    prepared.status === "ready" &&
    (await lacksPlanForTool(
      actor,
      prepared.fixes.map(({ fix }) => fix),
    ))
  ) {
    return { status: "subscriptionNeeded" };
  }

  return prepared.status === "ready"
    ? {
        fixes: prepared.fixes.map((entry) => {
          const { changes, effects, reason, unit, unitId } = describePreparedFix(entry);
          return { changes, effects, reason, unit, unitId };
        }),
        status: "checked",
      }
    : prepared;
}
