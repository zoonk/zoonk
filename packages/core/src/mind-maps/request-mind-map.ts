import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { type TransactionClient, isPrismaUniqueConstraintError, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../entitlements/claim-usage";
import { type RefusedUsage, isRefusedUsage } from "../entitlements/contract";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import {
  findPublicMindMapByKey,
  getMindMapIdentityKey,
  getPrivateMindMapIdentityKey,
} from "../library/identity/kinds/mind-map-identity";
import { findOwnSources } from "../library/sources/own-sources";
import { updateMindMapListing } from "./_utils/map-listing";
import { isDrawnOrDrawing } from "./_utils/mind-map-view";
import { ownMapInclude, toOwnMindMapView } from "./_utils/own-map-view";
import { type MindMapRequestInput, type OwnMindMapView } from "./own-map-contract";

export type MindMapRequestResult =
  | { status: "unauthorized" }
  | { status: "conflict" }
  | { sourceIds: string[]; status: "materialUnavailable" }
  | { decision: RefusedUsage; status: "refused" }
  | { mindMap: OwnMindMapView; status: "ready" };

type SentRequest = {
  clientKey: string;
  inputHash: string;
  language: string;
  sourceIds: string[];
  words: string | null;
};

function hashInput({
  language,
  sourceIds,
  words,
}: Pick<MindMapRequestInput, "language"> & { sourceIds: string[]; words: string | null }) {
  return createHash("sha256")
    .update(JSON.stringify({ language, sourceIds: sourceIds.toSorted(), words }))
    .digest("hex");
}

async function answerWith(id: string): Promise<MindMapRequestResult> {
  const row = await prisma.learnerMindMap.findUniqueOrThrow({
    include: ownMapInclude,
    where: { id },
  });

  return { mindMap: await toOwnMindMapView({ now: new Date(), row }), status: "ready" };
}

/** The same submit sent again answers with its map; the same key with other input conflicts. */
async function replaySent({
  sent,
  userId,
}: {
  sent: SentRequest;
  userId: string;
}): Promise<MindMapRequestResult | null> {
  const row = await prisma.learnerMindMap.findUnique({
    select: { id: true, inputHash: true },
    where: { userClientKey: { clientKey: sent.clientKey, userId } },
  });

  if (!row) {
    return null;
  }

  return row.inputHash === sent.inputHash ? answerWith(row.id) : { status: "conflict" };
}

/** A public map already made under the very words typed is opened with no model call and no claim. */
async function findExactPublicMap(sent: SentRequest): Promise<string | null> {
  if (!sent.words || sent.sourceIds.length > 0) {
    return null;
  }

  const map = await findPublicMindMapByKey({
    identityKey: getMindMapIdentityKey(sent.words),
    language: sent.language,
  });

  return map && isDrawnOrDrawing({ map, now: new Date() }) ? map.id : null;
}

function rowData({ id, sent, userId }: { id: string; sent: SentRequest; userId: string }) {
  return {
    clientKey: sent.clientKey,
    id,
    inputHash: sent.inputHash,
    language: sent.language,
    sourceIds: sent.sourceIds,
    userId,
    words: sent.words,
  };
}

async function linkExactMap({
  mindMapId,
  sent,
  userId,
}: {
  mindMapId: string;
  sent: SentRequest;
  userId: string;
}): Promise<string> {
  const id = randomUUID();

  const map = await prisma.mindMap.findUniqueOrThrow({
    select: { title: true },
    where: { id: mindMapId },
  });

  await prisma.learnerMindMap.create({
    data: {
      ...rowData({ id, sent, userId }),
      mindMapId,
      origin: "reused",
      status: "linked",
      title: map.title,
    },
  });

  return id;
}

/**
 * A map of the learner's own material is theirs alone: no lookup, its drawing is claimed now. The
 * same material and words make one map per learner, so sending them again opens it, and a failed
 * one is drawn again under the claim it already paid.
 */
async function createMaterialMap({
  id,
  sent,
  transaction,
  viewer,
}: {
  id: string;
  sent: SentRequest;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<RefusedUsage | null> {
  const identityKey = getPrivateMindMapIdentityKey({
    inputHash: sent.inputHash,
    ownerId: viewer.userId,
  });

  await transaction.mindMap.createMany({
    data: {
      identityKey,
      language: sent.language,
      normalizedTitle: "",
      ownerId: viewer.userId,
      scope: "",
      title: "",
      visibility: "private",
    },
    skipDuplicates: true,
  });

  const [locked] = await transaction.$queryRaw<{ id: string }[]>`
    SELECT id FROM mind_maps
    WHERE identity_key = ${identityKey} AND language = ${sent.language}
    FOR UPDATE`;

  const map = await transaction.mindMap.findUniqueOrThrow({ where: { id: locked?.id } });
  const now = new Date();

  if (!isDrawnOrDrawing({ map, now })) {
    const { decision } = await claimUsageInWrite({
      kind: "mindMap",
      targetId: map.id,
      transaction,
      viewer,
    });

    if (isRefusedUsage(decision)) {
      return decision;
    }

    await transaction.mindMap.update({
      data: { runId: null, status: "running", updatedAt: now },
      where: { id: map.id },
    });
  }

  await transaction.learnerMindMap.create({
    data: { ...rowData({ id, sent, userId: viewer.userId }), mindMapId: map.id, status: "linked" },
  });

  return null;
}

/** Typed words take one small model call to read, claimed here; the map's drawing is claimed only once nothing like it exists. */
async function createReadingRequest({
  id,
  sent,
  transaction,
  viewer,
}: {
  id: string;
  sent: SentRequest;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<RefusedUsage | null> {
  const { decision } = await claimUsageInWrite({
    kind: "assist",
    targetId: id,
    transaction,
    viewer,
  });

  if (isRefusedUsage(decision)) {
    return decision;
  }

  await transaction.learnerMindMap.create({ data: rowData({ id, sent, userId: viewer.userId }) });
  return null;
}

async function admitRequest({
  sent,
  viewer,
}: {
  sent: SentRequest;
  viewer: EntitlementViewer;
}): Promise<{ id: string; status: "admitted" } | { decision: RefusedUsage; status: "refused" }> {
  const id = randomUUID();

  const admitted = await writeLearnerChange<
    { id: string; status: "admitted" },
    { decision: RefusedUsage; status: "refused" }
  >({ userId: viewer.userId }, async (transaction) => {
    const create = sent.sourceIds.length > 0 ? createMaterialMap : createReadingRequest;
    const refusal = await create({ id, sent, transaction, viewer });

    if (refusal) {
      return unchanged({ decision: refusal, status: "refused" as const });
    }

    await oweFollowUps({
      db: transaction,
      followUps: [{ input: { learnerMapId: id }, kind: "makeMindMap" }],
      userId: viewer.userId,
    });

    return { id, status: "admitted" as const };
  });

  if (admitted.status === "admitted") {
    revalidateCacheTags([getAllowanceCacheTag(viewer.userId)]);
  }

  return admitted;
}

async function startRequest({
  sent,
  viewer,
}: {
  sent: SentRequest;
  viewer: EntitlementViewer;
}): Promise<MindMapRequestResult> {
  const exactId = await findExactPublicMap(sent);

  if (exactId) {
    const id = await linkExactMap({ mindMapId: exactId, sent, userId: viewer.userId });
    await updateMindMapListing(exactId);
    return answerWith(id);
  }

  const admitted = await admitRequest({ sent, viewer });

  return admitted.status === "refused"
    ? { decision: admitted.decision, status: "refused" }
    : answerWith(admitted.id);
}

/**
 * A learner's or a guest's submit only. Typed words are read by a model, then matched with maps
 * already made, so an existing map costs no drawing; the learner's own material makes a private
 * map with no lookup. The same submit sent twice, even at once, makes one request.
 */
export async function requestMindMap(input: MindMapRequestInput): Promise<MindMapRequestResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const words = input.words?.trim() || null;

  const own = await findOwnSources({
    origin: "upload",
    sourceIds: input.sourceIds ?? [],
    userId: viewer.userId,
  });

  if (own.unresolved.length > 0) {
    return { sourceIds: own.unresolved, status: "materialUnavailable" };
  }

  if (!words && own.resolved.length === 0) {
    return { sourceIds: [], status: "materialUnavailable" };
  }

  // The ids as sent, so the same submit hashes the same after an upload is merged into a shared copy.
  const sent: SentRequest = {
    clientKey: input.clientKey,
    inputHash: hashInput({
      language: input.language,
      sourceIds: [...new Set(input.sourceIds)],
      words,
    }),
    language: input.language,
    sourceIds: own.resolved,
    words,
  };

  const replay = await replaySent({ sent, userId: viewer.userId });

  if (replay) {
    return replay;
  }

  const { data, error } = await safeAsync(() => startRequest({ sent, viewer }));

  if (error && isPrismaUniqueConstraintError(error)) {
    return (await replaySent({ sent, userId: viewer.userId })) ?? { status: "conflict" };
  }

  if (error) {
    throw error;
  }

  return data;
}
