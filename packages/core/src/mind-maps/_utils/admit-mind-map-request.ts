import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, found, prisma, queryRows, sql } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { type EntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { type RefusedUsage, isRefusedUsage } from "../../entitlements/contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getPrivateMindMapIdentityKey } from "../../library/identity/kinds/mind-map-identity";
import { settleLearnerOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { isDrawnOrDrawing, releaseEndedDrawing } from "./standalone-map-run";

/** A submit as the server reads it: `inputHash` is its identity, `sourceIds` the files it may read now. */
export type SentRequest = {
  clientKey: string;
  inputHash: string;
  language: string;
  sourceIds: string[];
  words: string | null;
};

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

export async function linkExactMap({
  mindMapId,
  sent,
  userId,
}: {
  mindMapId: string;
  sent: SentRequest;
  userId: string;
}): Promise<string> {
  const id = randomUUID();

  const map = await prisma.orm.public.MindMap.where({ id: mindMapId })
    .select("title")
    .firstOrThrow();

  await prisma.orm.public.LearnerMindMap.create({
    ...rowData({ id, sent, userId }),
    mindMapId,
    origin: "reused",
    status: "linked",
    title: map.title,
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

  await transaction.orm.public.MindMap.createAndCount(
    [
      {
        identityKey,
        language: sent.language,
        normalizedTitle: "",
        ownerId: viewer.userId,
        scope: "",
        title: "",
        visibility: "private",
      },
    ],
    { onConflict: "skip" },
  );

  const [locked] = await queryRows(
    sql`
    SELECT id FROM mind_maps
    WHERE identity_key = ${identityKey} AND language = ${sent.language}
    FOR UPDATE`,
    { id: "pg/text@1" },
    transaction,
  );

  if (!locked) {
    throw new Error("The mind map just made is missing");
  }

  const map = await transaction.orm.public.MindMap.where({ id: locked.id }).firstOrThrow();
  const now = new Date();

  if (!isDrawnOrDrawing(map)) {
    const { decision } = await claimUsageInWrite({
      kind: "mindMap",
      targetId: map.id,
      transaction,
      viewer,
    });

    if (isRefusedUsage(decision)) {
      return decision;
    }

    await found(
      transaction.orm.public.MindMap.where({ id: map.id }).updateAll({
        runId: null,
        status: "running",
        updatedAt: now,
      }),
    );
  }

  await transaction.orm.public.LearnerMindMap.create({
    ...rowData({ id, sent, userId: viewer.userId }),
    mindMapId: map.id,
    status: "linked",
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

  await transaction.orm.public.LearnerMindMap.create(rowData({ id, sent, userId: viewer.userId }));
  return null;
}

export async function admitRequest({
  sent,
  viewer,
}: {
  sent: SentRequest;
  viewer: EntitlementViewer;
}): Promise<{ id: string; status: "admitted" } | { decision: RefusedUsage; status: "refused" }> {
  const id = randomUUID();

  if (sent.sourceIds.length > 0) {
    const identityKey = getPrivateMindMapIdentityKey({
      inputHash: sent.inputHash,
      ownerId: viewer.userId,
    });

    await releaseEndedDrawing({ identityKey, language: sent.language });
  }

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

  await settleLearnerOnboardingMissions({ userId: viewer.userId });

  if (admitted.status === "admitted") {
    revalidateCacheTags([getAllowanceCacheTag(viewer.userId)]);
  }

  return admitted;
}
