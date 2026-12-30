import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { findAsk } from "./_utils/draft-ask-row";
import { failDraftAsk } from "./draft-work";

// copied-on-purpose: it shares only who may drop something with `dropLessonDraft`.
/** Gives up on a recording nobody will choose again. A draft it already became stays. */
export async function dropDraftAsk({
  id,
  organizationId: asked,
}: {
  id: string;
  organizationId?: string;
}): Promise<BrandRefusal | { status: "dropped" }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const ask = isUuid(id) ? await findAsk({ id, organizationId }) : null;

  if (ask?.state === "cutting") {
    await failDraftAsk({ askId: ask.id, problem: "broke" });
  }

  return { status: "dropped" };
}
