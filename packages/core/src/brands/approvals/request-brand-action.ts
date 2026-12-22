import "server-only";
import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { MAIN_URL } from "@zoonk/utils/url";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { bindBrandAction, requestIdentifier } from "./_utils/stored-request";
import { BRAND_ACTIONS, type BrandActionInput } from "./brand-actions";
import { type BrandActionRefusal } from "./define-brand-action";

/** Long enough to set up a first passkey on the way. */
const REQUEST_MS = 1_800_000;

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
  action: BrandActionInput;
  /** Needed only away from the company's own site, whose address already names it. */
  organizationId?: string;
}): Promise<
  | BrandRefusal
  | { status: "invalid" }
  | BrandActionRefusal
  | { status: "approvalNeeded"; url: string }
> {
  const actor = await getBrandActor({ organizationId, role: BRAND_ACTIONS[action.kind].role });

  if (actor.status !== "ready") {
    return actor;
  }

  const bound = bindBrandAction(action);

  if (!bound) {
    return { status: "invalid" };
  }

  const current = await bound.read(actor);

  if (current.status === "refused") {
    return current;
  }

  const requestId = randomUUID();

  await prisma.verification.create({
    data: {
      expiresAt: new Date(Date.now() + REQUEST_MS),
      identifier: requestIdentifier(requestId),
      value: JSON.stringify({
        action: { input: bound.input, kind: action.kind },
        organizationId: actor.organizationId,
        status: "waiting",
        userId: actor.userId,
      }),
    },
  });

  return { status: "approvalNeeded", url: new URL(`/approve/${requestId}`, MAIN_URL).toString() };
}
