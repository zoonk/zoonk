import "server-only";
import { createHash } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { countRows, prisma } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { type PasskeyHold, passPasskeyGate } from "../../approvals/passkey-gate";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { siteUrl } from "../sites/site-url";
import { bindBrandAction, moveRequest, readRequest, runClaimed } from "./_utils/stored-request";
import { BRAND_ACTIONS, type BrandActionReview } from "./brand-actions";
import { type BrandActionRefusal } from "./define-brand-action";

type Ended =
  | BrandRefusal
  | { returnTo: string; status: "done" | "running" }
  | (BrandActionRefusal & { returnTo: string });

/** The request and what it would do, read now, for the person it belongs to and no one else. */
async function openRequest(requestId: string) {
  const stored = await readRequest(requestId);

  if (!stored) {
    return { status: "notFound" } as const;
  }

  const { action, organizationId, userId } = stored.request;
  const definition = BRAND_ACTIONS[action.kind];
  const actor = await getBrandActor({ organizationId, role: definition.role });

  if (actor.status !== "ready") {
    return actor;
  }

  const bound = bindBrandAction(action);

  if (actor.userId !== userId || !bound) {
    return { status: "notFound" } as const;
  }

  const returnTo =
    stored.request.returnTo ?? siteUrl({ path: definition.returnPath, slug: actor.slug });

  if (stored.request.status !== "waiting") {
    return { returnTo, status: stored.request.status } as const;
  }

  const current = await bound.read(actor);

  if (current.status === "refused") {
    return { ...current, returnTo };
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `bound` was read with this kind.
  const review = { details: current.details, kind: action.kind } as BrandActionReview;

  const reviewed = createHash("sha256")
    .update(JSON.stringify([action, organizationId, userId, review]))
    .digest("base64url");

  return { actor, bound, returnTo, review, reviewed, status: "ready", stored } as const;
}

/** What the approval page shows. Reading it changes nothing. */
export async function getBrandActionRequest(requestId: string): Promise<
  | Ended
  | {
      action: BrandActionReview;
      company: { color: string | null; logo: string | null; name: string };
      hasPasskey: boolean;
      returnTo: string;
      /** Names what the page shows, so a passkey approves that and nothing newer. */
      reviewed: string;
      status: "ready";
      /** The tool that prepared it, such as Claude; null for a person's own press. */
      via: string | null;
    }
> {
  const opened = await openRequest(requestId);

  if (opened.status !== "ready") {
    return opened;
  }

  const { organizationId, userId } = opened.actor;

  const { clientId } = opened.stored.request;

  const [company, passkeys, client] = await Promise.all([
    prisma.orm.public.Organization.where({ id: organizationId })
      .select("logo", "name")
      .include("brandSite", (brandSite) => brandSite.select("color"))
      .firstOrThrow(),
    countRows(prisma.orm.public.Passkey.where({ userId })),
    clientId ? prisma.orm.public.OauthClient.where({ clientId }).select("name").first() : null,
  ]);

  return {
    action: opened.review,
    company: { color: company.brandSite?.color ?? null, logo: company.logo, name: company.name },
    hasPasskey: passkeys > 0,
    returnTo: opened.returnTo,
    reviewed: opened.reviewed,
    status: "ready",
    via: client?.name ?? null,
  };
}

/**
 * Approves a request on zoonk.com and runs it. Without `approval` it returns what the person's own
 * passkey has to sign: a single-use challenge for this request and for what the page showed
 * (`reviewed`). A signature is spent on its first use, and a request runs once however many
 * browsers approve it.
 */
export async function approveBrandAction({
  approval,
  requestId,
  reviewed,
}: {
  approval?: PasskeyAssertion;
  requestId: string;
  reviewed: string;
}): Promise<Ended | PasskeyHold | { status: "changed" }> {
  const opened = await openRequest(requestId);

  if (opened.status !== "ready") {
    return opened;
  }

  if (opened.reviewed !== reviewed) {
    return { status: "changed" };
  }

  const { actor, bound, returnTo, review, stored } = opened;

  const gate = await passPasskeyGate({
    approval,
    identifier: `brand-action-approval:${requestId}:${reviewed}`,
    origin: PASSKEY_REGISTRATION_ORIGIN,
    userId: actor.userId,
  });

  if (gate.status !== "approved") {
    return gate;
  }

  const claimed = await moveRequest(stored, { status: "running" });

  if (!claimed) {
    return { returnTo, status: "running" };
  }

  const result = await runClaimed(claimed, () => bound.run(actor));

  if (result.status === "refused") {
    await moveRequest(claimed, { status: "waiting" });
    return { ...result, returnTo };
  }

  await moveRequest(claimed, {
    returnTo: result.opensOnce ? undefined : result.returnTo,
    status: "done",
  });

  logInfo(
    JSON.stringify({
      action: review.kind,
      actorUserId: actor.userId,
      event: "brand.action",
      organizationId: actor.organizationId,
    }),
  );

  return { returnTo: result.returnTo ?? returnTo, status: "done" };
}
