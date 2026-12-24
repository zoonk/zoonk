import "server-only";
import { logInfo } from "@zoonk/utils/logger";
import { type BrandActor } from "../../_utils/brand-actor";
import { type BrandActionKind } from "../brand-actions";

/** Who did what for a company, with or without a passkey. */
export function logBrandAction(
  { organizationId, userId }: Pick<BrandActor, "organizationId" | "userId">,
  action: BrandActionKind,
): void {
  logInfo(JSON.stringify({ action, actorUserId: userId, event: "brand.action", organizationId }));
}
