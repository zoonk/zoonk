import { logInfo } from "@zoonk/utils/logger";
import { type CompanyCaller } from "../../../companies/company-caller";

/** One line per change: who, for which company, which batch and what happened, never the content. */
export function logBrandChange({
  action,
  actor,
  batchId,
  outcome,
}: {
  action:
    | "approve"
    | "makeMedia"
    | "propose"
    | "publish"
    | "reject"
    | "resume"
    | "undo"
    | "withdraw";
  actor: CompanyCaller;
  batchId: string | null;
  outcome: string;
}) {
  logInfo(
    JSON.stringify({
      action,
      actorUserId: actor.userId,
      batchId,
      clientId: actor.clientId,
      event: "brand.change",
      organizationId: actor.organizationId,
      outcome,
    }),
  );
}
