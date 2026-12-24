import "server-only";
import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import {
  type LearnerMindMapOrigin,
  type MindMap,
  type TransactionClient,
  found,
  likePattern,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { normalizeString, pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { getEntitlementViewerFor } from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { isRefusedUsage } from "../entitlements/contract";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import {
  adoptableChapterMapWhere,
  getMindMapIdentityKey,
  getPrivateMindMapIdentityKey,
} from "../library/identity/kinds/mind-map-identity";
import { settleLearnerOnboardingMissions } from "../onboarding-missions/settle-onboarding-missions";
import { updateMindMapListing } from "./_utils/map-listing";
import { isDrawnOrDrawing, releaseEndedDrawing } from "./_utils/standalone-map-run";
import { type MindMapRequestFacts } from "./standalone-map-requests";

/** A public map's page address from its title, numbered when another map has it. */
export async function pickSlug({
  title,
  transaction,
}: {
  title: string;
  transaction: TransactionClient;
}): Promise<string> {
  const base = toSlug(title) || "mind-map";

  const taken = await transaction.orm.public.MindMap.where((row) =>
    row.slug.like(likePattern.startsWith(base)),
  )
    .select("slug")
    .all();

  return pickAvailableSlug({ base, taken: taken.flatMap((row) => row.slug ?? []) });
}

/**
 * Workflow bridge, no model call: copies a public chapter's finished, checked map into a public
 * map. The chapter's eligibility is read again here, so a chapter that became private or whose map
 * changed since it was matched is never copied. Null when it no longer qualifies.
 */
export async function adoptChapterMindMap({
  chapterId,
  language,
  reading,
}: {
  chapterId: string;
  language: string;
  reading: MindMapRequestReading;
}): Promise<string | null> {
  return prisma.transaction(async (transaction) => {
    const adopted = await transaction.orm.public.MindMap.where({ chapterId }).select("id").first();

    if (adopted) {
      return adopted.id;
    }

    const source = await transaction.orm.public.ChapterMindMap.where(
      adoptableChapterMapWhere({ language }),
    )
      .where({ chapterId })
      .first();

    if (!source?.structure) {
      return null;
    }

    const identityKey = getMindMapIdentityKey(reading.title);

    await transaction.orm.public.MindMap.createAndCount(
      [
        {
          chapterId,
          generatedAt: source.generatedAt,
          identityKey,
          imageCheckedAt: source.imageCheckedAt,
          imageHeight: source.imageHeight,
          imageModel: source.imageModel,
          imageUrl: source.imageUrl,
          imageWidth: source.imageWidth,
          language,
          listable: reading.listable,
          model: source.model,
          normalizedTitle: normalizeString(reading.title),
          promptVersion: source.promptVersion,
          scope: reading.scopeLine,
          slug: await pickSlug({ title: reading.title, transaction }),
          status: "completed",
          structure: source.structure,
          thumbnailUrl: source.thumbnailUrl,
          title: reading.title,
          visibility: "public",
        },
      ],
      { onConflict: "skip" },
    );

    const map = await transaction.orm.public.MindMap.where({
      identityKey,
      language,
      ownerId: null,
      visibility: "public",
    })
      .select("id")
      .first();

    return map?.id ?? null;
  });
}

/** A new map for this request: a shared topic, or one private to the learner. */
export type MindMapTarget =
  | { kind: "existing"; mindMapId: string }
  | { kind: "public"; nearMapIds: string[]; reading: MindMapRequestReading }
  | { kind: "private"; reading: MindMapRequestReading };

export type MindMapAdmission =
  | { draw: boolean; mindMapId: string; status: "linked" }
  | { status: "notDrawn" }
  | { status: "settled" };

async function insertTarget({
  inputHash,
  language,
  target,
  transaction,
  userId,
}: {
  inputHash: string;
  language: string;
  target: Exclude<MindMapTarget, { kind: "existing" }>;
  transaction: TransactionClient;
  userId: string;
}): Promise<MindMap> {
  const { reading } = target;
  const isPublic = target.kind === "public";
  const normalizedTitle = getMindMapIdentityKey(reading.title);

  const identityKey = isPublic
    ? normalizedTitle
    : getPrivateMindMapIdentityKey({ inputHash, ownerId: userId });

  await transaction.orm.public.MindMap.createAndCount(
    [
      {
        identityKey,
        language,
        listable: isPublic && reading.listable,
        normalizedTitle,
        ownerId: isPublic ? null : userId,
        scope: reading.scopeLine,
        slug: isPublic ? await pickSlug({ title: reading.title, transaction }) : null,
        title: reading.title,
        visibility: isPublic ? "public" : "private",
      },
    ],
    { onConflict: "skip" },
  );

  const owner = isPublic ? null : userId;

  // The key's owner is checked too, so no title can ever name another learner's private map.
  const [map] = await queryRows(
    sql`
    SELECT id FROM mind_maps
    WHERE identity_key = ${identityKey}
      AND language = ${language}
      AND owner_id IS NOT DISTINCT FROM ${owner}::uuid
      AND visibility = ${isPublic ? "public" : "private"}::"LibraryVisibility"
    FOR UPDATE`,
    { id: "pg/text@1" },
    transaction,
  );

  if (!map) {
    throw new Error("A mind map's key belongs to another map.");
  }

  return transaction.orm.public.MindMap.where({ id: map.id }).firstOrThrow();
}

async function lockExisting(transaction: TransactionClient, mindMapId: string) {
  await queryRows(
    sql`SELECT id FROM mind_maps WHERE id = ${mindMapId}::uuid FOR UPDATE`,
    {},
    transaction,
  );

  return transaction.orm.public.MindMap.where({ id: mindMapId }).firstOrThrow();
}

function linkRequest({
  mindMap,
  origin,
  requestId,
  transaction,
}: {
  mindMap: MindMap;
  origin: LearnerMindMapOrigin;
  requestId: string;
  transaction: TransactionClient;
}) {
  return transaction.orm.public.LearnerMindMap.where({
    id: requestId,
    status: "reading",
  }).updateAndCount({ mindMapId: mindMap.id, origin, status: "linked", title: mindMap.title });
}

/**
 * Workflow bridge, no model call. A map that's drawn or being drawn is joined free, whoever asked
 * for it first. Otherwise its drawing is claimed against the learner's mind maps in the same write
 * that inserts it under its unique key, so two requests for one topic draw it once, and a refused
 * claim leaves no map behind: the request ends not drawn, offering the maps closest to it. The
 * request is admitted for whoever owns it now, so a guest who signs in mid-run keeps it.
 */
export async function admitMindMapRequest({
  request,
  target,
}: {
  request: Pick<MindMapRequestFacts, "id" | "language">;
  target: MindMapTarget;
}): Promise<MindMapAdmission> {
  const now = new Date();

  const sent = await prisma.orm.public.LearnerMindMap.where({ id: request.id })
    .select("inputHash", "userId")
    .first();

  if (!sent) {
    return { status: "settled" };
  }

  const { inputHash, userId } = sent;

  if (target.kind === "existing") {
    await releaseEndedDrawing({ id: target.mindMapId });
  } else {
    const identityKey =
      target.kind === "public"
        ? getMindMapIdentityKey(target.reading.title)
        : getPrivateMindMapIdentityKey({ inputHash, ownerId: userId });

    await releaseEndedDrawing({ identityKey, language: request.language });
  }

  const admission = await writeLearnerChange<MindMapAdmission>({ userId }, async (transaction) => {
    const current = await transaction.orm.public.LearnerMindMap.where({ id: request.id })
      .select("status")
      .first();

    if (current?.status !== "reading") {
      return unchanged({ status: "settled" as const });
    }

    const mindMap =
      target.kind === "existing"
        ? await lockExisting(transaction, target.mindMapId)
        : await insertTarget({
            inputHash,
            language: request.language,
            target,
            transaction,
            userId,
          });

    if (isDrawnOrDrawing(mindMap)) {
      await linkRequest({ mindMap, origin: "reused", requestId: request.id, transaction });
      return { draw: false, mindMapId: mindMap.id, status: "linked" as const };
    }

    const viewer = await getEntitlementViewerFor(userId, transaction);

    if (!viewer) {
      return unchanged({ status: "settled" as const });
    }

    const { decision } = await claimUsageInWrite({
      kind: "mindMap",
      targetId: mindMap.id,
      transaction,
      viewer,
    });

    if (isRefusedUsage(decision)) {
      return unchanged({ status: "notDrawn" as const });
    }

    await found(
      transaction.orm.public.MindMap.where({ id: mindMap.id }).updateAll({
        runId: null,
        status: "running",
        updatedAt: now,
      }),
    );

    await linkRequest({ mindMap, origin: "made", requestId: request.id, transaction });
    return { draw: true, mindMapId: mindMap.id, status: "linked" as const };
  });

  await settleLearnerOnboardingMissions({ userId });

  if (admission.status === "notDrawn") {
    await prisma.orm.public.LearnerMindMap.where({
      id: request.id,
      status: "reading",
    }).updateAndCount({
      nearMapIds: target.kind === "public" ? target.nearMapIds : [],
      status: "notDrawn",
    });
  }

  if (admission.status === "linked") {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
    await updateMindMapListing(admission.mindMapId);
  }

  return admission;
}
