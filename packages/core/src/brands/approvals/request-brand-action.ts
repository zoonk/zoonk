import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { MAIN_URL } from "@zoonk/utils/url";
import { type z } from "zod";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type BrandActor, type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { bindBrandAction, brandActionSchema, requestIdentifier } from "./_utils/stored-request";
import { BRAND_ACTIONS } from "./brand-actions";
import { type BrandActionRefusal } from "./define-brand-action";

/** Long enough to set up a first passkey on the way. */
const REQUEST_MS = 1_800_000;
/** Someone whose AI prepared it may be away from the screen. */
const TOOL_REQUEST_MS = MS_PER_DAY;

type StoredAction =
  | { status: "invalid" }
  | BrandActionRefusal
  | { expiresAt: Date; status: "approvalNeeded"; url: string };

/**
 * Internal: `actor` was checked for this company and this action's role. Only that same person can
 * open and sign it, also when a tool of theirs prepared it.
 */
export async function storeBrandAction(
  actor: BrandActor,
  action: z.infer<typeof brandActionSchema>,
): Promise<StoredAction> {
  const bound = bindBrandAction(action);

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

  await prisma.verification.create({
    data: {
      expiresAt,
      identifier: requestIdentifier(requestId),
      value: JSON.stringify({
        action: { input: bound.input, kind: action.kind },
        ...(isTool && { clientId: actor.clientId }),
        organizationId: actor.organizationId,
        status: "waiting",
        userId: actor.userId,
      }),
    },
  });

  return {
    expiresAt,
    status: "approvalNeeded",
    url: new URL(`/approve/${requestId}`, MAIN_URL).toString(),
  };
}

/**
 * Asks to do something that needs a passkey. Nothing happens yet: `url` is the page on zoonk.com
 * where this same person reads it and approves it, which runs it and brings them back. The request
 * holds the person, the company, the action and its exact inputs, so nothing else can be approved
 * with it.
 */
export async function requestBrandAction({
  action,
  organizationId,
}: {
  action: unknown;
  /** Needed only away from the company's own site, whose address already names it. */
  organizationId?: string;
}): Promise<BrandRefusal | StoredAction> {
  const parsed = brandActionSchema.safeParse(action);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { role } = BRAND_ACTIONS[parsed.data.kind];
  const actor = await getBrandActor({ organizationId, role });
  return actor.status === "ready" ? storeBrandAction(actor, parsed.data) : actor;
}
