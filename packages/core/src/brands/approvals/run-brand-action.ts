import "server-only";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandActor, type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { logBrandAction } from "./_utils/log-brand-action";
import {
  APPROVED_ACTIONS,
  type ApprovedActionKind,
  type BrandActionKind,
  DIRECT_ACTIONS,
} from "./brand-actions";
import { type BrandActionResult } from "./define-brand-action";
import { storeBrandAction } from "./store-brand-action";

const ACTIONS = { ...APPROVED_ACTIONS, ...DIRECT_ACTIONS };

const actionSchema = z.object({
  input: z.unknown(),
  kind: z.custom<BrandActionKind>(
    (kind) => typeof kind === "string" && Object.hasOwn(ACTIONS, kind),
  ),
});

function isApproved(kind: BrandActionKind): kind is ApprovedActionKind {
  return Object.hasOwn(APPROVED_ACTIONS, kind);
}

/**
 * Does what a person pressed in the dashboard, at once: their session, membership and role are read
 * fresh, and an AI tool's token never passes. Downloading people's names and emails and making
 * someone an admin or an owner wait for a passkey instead, on zoonk.com (`approvalNeeded`).
 */
export async function runBrandAction({
  action,
  organizationId,
}: {
  action: unknown;
  /** Needed only away from the company's own site, whose address already names it. */
  organizationId?: string;
}): Promise<
  | BrandActionResult
  | BrandRefusal
  | Exclude<Awaited<ReturnType<typeof storeBrandAction>>, BrandActionResult>
> {
  const { data } = actionSchema.safeParse(action);

  if (!data) {
    return { status: "invalid" };
  }

  const { input, kind } = data;
  const actor = await getBrandActor({ organizationId, role: ACTIONS[kind].role });

  if (actor.status !== "ready") {
    return actor;
  }

  if (isApproved(kind) && APPROVED_ACTIONS[kind].passkey === "always") {
    return storeBrandAction(actor, { input, kind });
  }

  const bound: { run: (person: BrandActor) => Promise<BrandActionResult> } | null =
    ACTIONS[kind].bind(input);

  if (!bound) {
    return { status: "invalid" };
  }

  const result = await bound.run(actor);

  if (result.status === "done") {
    logBrandAction(actor, kind);
  }

  // Refused means the page shows something older than what's there.
  if (result.status === "refused" || !result.returnTo) {
    revalidateCacheTags([brandTeamTag(actor.organizationId)]);
  }

  return result;
}
