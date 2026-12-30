import "server-only";
import { db } from "@zoonk/db";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { readDraftPictures } from "../lesson-drafts/_utils/draft-pictures";
import { findAsk } from "./_utils/draft-ask-row";
import { saveAskedDraft } from "./_utils/save-asked-draft";
import { toDraft } from "./_utils/to-draft";
import { finishRecordedDraftSchema } from "./contract";

/**
 * Makes the draft once the device that has the recording cut its pictures and sent them, which any
 * of the team's can do. One it couldn't take leaves its screen without a picture, for them to pick.
 */
export async function finishRecordedDraft({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<BrandRefusal | { draftId: string; status: "ready" } | { status: "invalid" }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const parsed = finishRecordedDraftSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { id, pictures } = parsed.data;
  const ask = await findAsk({ id, organizationId });

  if (!ask) {
    return { status: "notFound" };
  }

  if (ask.draftId) {
    return { draftId: ask.draftId, status: "ready" };
  }

  if (
    ask.input.kind !== "recording" ||
    !ask.steps ||
    pictures.length !== ask.steps.screens.length
  ) {
    return { status: "invalid" };
  }

  const { input: place, steps } = ask;

  const [own, product] = await Promise.all([
    readDraftPictures({ ids: pictures.filter((picture) => picture !== null), organizationId }),
    ask.input.productId
      ? db.query.products.findFirst({
          columns: { website: true },
          where: { id: ask.input.productId, organizationId },
        })
      : undefined,
  ]);

  const ids = new Set(own.map((picture) => picture.id));

  if (ids.size === 0) {
    return { status: "invalid" };
  }

  const draftId = await saveAskedDraft({
    askId: id,
    draft: toDraft({
      ...steps,
      place,
      screens: steps.screens.map((screen, index) => {
        const pictureId = pictures[index] ?? null;
        return { ...screen, pictureId: pictureId && ids.has(pictureId) ? pictureId : null };
      }),
      website: product?.website ?? null,
    }),
  });

  return draftId ? { draftId, status: "ready" } : { status: "notFound" };
}
