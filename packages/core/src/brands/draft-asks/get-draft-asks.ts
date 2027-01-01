import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { findAsk, listDraftedLanguages, listOpenAsks, toDraftAsk } from "./_utils/draft-ask-row";
import { findOpenLanguages } from "./_utils/open-languages";
import { type DraftAsk, type LessonNote } from "./contract";

export async function getDraftAsk({
  id,
  organizationId: asked,
}: {
  id: string;
  organizationId?: string;
}): Promise<BrandRefusal | { ask: DraftAsk; status: "ready" }> {
  const reader = await getBrandReader(asked);

  if (reader.status !== "ready") {
    return reader;
  }

  const ask = isUuid(id) ? await findAsk({ id, organizationId: reader.organizationId }) : null;
  return ask ? { ask: toDraftAsk(ask), status: "ready" } : { status: "notFound" };
}

/** What the lesson a draft became left out of its material. `id` is the draft's, or its lesson's. */
export async function getLeftOut({
  id,
  organizationId: asked,
}: {
  id: string;
  organizationId?: string;
}): Promise<LessonNote[]> {
  const reader = await getBrandReader(asked);

  if (reader.status !== "ready" || !isUuid(id)) {
    return [];
  }

  const draft = await db.query.brandLessonDrafts.findFirst({
    columns: { id: true },
    where: { OR: [{ id }, { lessonId: id }], organizationId: reader.organizationId },
  });

  // A draft goes by the id of the ask that made it.
  const ask = draft && (await findAsk({ id: draft.id, organizationId: reader.organizationId }));
  return ask?.report?.leftOut ?? [];
}

export async function listOpenDraftAsks(
  asked?: string,
): Promise<BrandRefusal | { asks: DraftAsk[]; status: "ready" }> {
  const reader = await getBrandReader(asked);

  if (reader.status !== "ready") {
    return reader;
  }

  const asks = await listOpenAsks(reader.organizationId);
  return { asks: asks.map((ask) => toDraftAsk(ask)), status: "ready" };
}

export async function listOpenLanguages({
  lessonId,
  organizationId: asked,
}: {
  lessonId: string;
  organizationId?: string;
}): Promise<string[]> {
  const reader = await getBrandReader(asked);

  if (reader.status !== "ready" || !isUuid(lessonId)) {
    return [];
  }

  const place = { lessonId, organizationId: reader.organizationId };

  const [open, drafted] = await Promise.all([
    findOpenLanguages(place),
    listDraftedLanguages(place),
  ]);

  return open.filter((language) => !drafted.includes(language));
}
