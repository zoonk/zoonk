import "server-only";
import { randomUUID } from "node:crypto";
import { db, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { MAIN_URL } from "@zoonk/utils/url";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type BrandActor } from "../_utils/brand-actor";
import { bindApprovedAction, requestIdentifier } from "./_utils/stored-request";
import { type ApprovedActionKind } from "./brand-actions";
import { type BrandActionRefusal } from "./define-brand-action";

/** Long enough to set up a first passkey on the way. */
const REQUEST_MS = 1_800_000;
/** Someone whose AI prepared it may be away from the screen. */
const TOOL_REQUEST_MS = MS_PER_DAY;

/**
 * Keeps an action for its person's passkey. Nothing happens yet: `url` is the page on zoonk.com
 * where this same person reads it and approves it, which runs it and brings them back. The request
 * holds the person, the company, the action and its exact inputs, so nothing else can be approved
 * with it. Internal: `actor` was checked for this company and this action's role.
 */
export async function storeBrandAction(
  actor: BrandActor,
  action: { input: unknown; kind: ApprovedActionKind },
): Promise<
  | { status: "invalid" }
  | BrandActionRefusal
  | { expiresAt: Date; status: "approvalNeeded"; url: string }
> {
  const bound = bindApprovedAction(action);

  if (!bound) {
    return { status: "invalid" };
  }

  const current = await bound.read(actor);

  if (current.status === "refused") {
    return current;
  }

  const requestId = randomUUID();
  const isTool = actor.clientId !== DASHBOARD_CLIENT;
  const expiresAt = new Date(Date.now() + (isTool ? TOOL_REQUEST_MS : REQUEST_MS));

  await db
    .insert(tables.verifications)
    .values({
      expiresAt,
      identifier: requestIdentifier(requestId),
      value: JSON.stringify({
        action: { input: bound.input, kind: action.kind },
        ...(isTool && { clientId: actor.clientId }),
        organizationId: actor.organizationId,
        status: "waiting",
        userId: actor.userId,
      }),
    });

  return {
    expiresAt,
    status: "approvalNeeded",
    url: new URL(`/approve/${requestId}`, MAIN_URL).toString(),
  };
}
