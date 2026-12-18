import "server-only";
import { createHash } from "node:crypto";
import { isPrismaUniqueConstraintError, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage } from "../entitlements/contract";
import {
  findPublicMindMapByKey,
  getMindMapIdentityKey,
} from "../library/identity/kinds/mind-map-identity";
import { findOwnSources } from "../library/sources/own-sources";
import { type OnboardingMissionsView } from "../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../onboarding-missions/onboarding-missions-view";
import {
  settleLearnerOnboardingMissions,
  trackFinishedMissions,
} from "../onboarding-missions/settle-onboarding-missions";
import { type SentRequest, admitRequest, linkExactMap } from "./_utils/admit-mind-map-request";
import { updateMindMapListing } from "./_utils/map-listing";
import { ownMapInclude, toOwnMindMapView } from "./_utils/own-map-view";
import { isDrawnOrDrawing, resolveStandaloneMap } from "./_utils/standalone-map-run";
import {
  type MindMapRequestInput,
  type MindMapRetryInput,
  type OwnMindMapView,
} from "./own-map-contract";

type SubmitResult =
  | { status: "unauthorized" }
  | { status: "conflict" }
  | { sourceIds: string[]; status: "materialUnavailable" }
  | { decision: RefusedUsage; status: "refused" }
  | { mindMap: OwnMindMapView; status: "ready" };

export type MindMapRequestResult =
  | Exclude<SubmitResult, { status: "ready" }>
  | { mindMap: OwnMindMapView; onboardingMissions: OnboardingMissionsView | null; status: "ready" };

function hashInput({
  language,
  sourceIds,
  words,
}: Pick<MindMapRequestInput, "language"> & { sourceIds: string[]; words: string | null }) {
  return createHash("sha256")
    .update(JSON.stringify({ language, sourceIds: sourceIds.toSorted(), words }))
    .digest("hex");
}

async function answerWith(id: string): Promise<SubmitResult> {
  const row = await prisma.learnerMindMap.findUniqueOrThrow({
    include: ownMapInclude,
    where: { id },
  });

  return { mindMap: await toOwnMindMapView({ row }), status: "ready" };
}

/** The same submit sent again answers with its map; the same key with other input conflicts. */
async function replaySent({
  sent,
  userId,
}: {
  sent: SentRequest;
  userId: string;
}): Promise<SubmitResult | null> {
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

  return map && isDrawnOrDrawing(await resolveStandaloneMap(map, true)) ? map.id : null;
}

async function startRequest({
  sent,
  viewer,
}: {
  sent: SentRequest;
  viewer: EntitlementViewer;
}): Promise<SubmitResult> {
  const exactId = await findExactPublicMap(sent);

  if (exactId) {
    const id = await linkExactMap({ mindMapId: exactId, sent, userId: viewer.userId });
    await settleLearnerOnboardingMissions({ userId: viewer.userId });
    await updateMindMapListing(exactId);
    return answerWith(id);
  }

  const admitted = await admitRequest({ sent, viewer });

  return admitted.status === "refused"
    ? { decision: admitted.decision, status: "refused" }
    : answerWith(admitted.id);
}

/** The same submit sent twice, even at once, makes one request. */
async function submitOnce({
  sent,
  viewer,
}: {
  sent: SentRequest;
  viewer: EntitlementViewer;
}): Promise<SubmitResult> {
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

/** A map linked in this request (of material, or a public one by its title) answers with the missions it finished. */
async function submitRequest(input: {
  sent: SentRequest;
  viewer: EntitlementViewer;
}): Promise<MindMapRequestResult> {
  const { userId } = input.viewer;
  const { finished, result } = await trackFinishedMissions(() => submitOnce(input));

  if (result.status !== "ready") {
    return result;
  }

  return { ...result, onboardingMissions: await loadOnboardingMissionsView({ finished, userId }) };
}

/**
 * A learner's or a guest's submit only. Typed words are read by a model, then matched with maps
 * already made, so an existing map costs no drawing; the learner's own material makes a private
 * map with no lookup.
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

  return submitRequest({ sent, viewer });
}

/**
 * A failed map's request sent again as the learner first sent it: its words and material, read
 * again only if the learner can still read every file, under its first identity, so a map they
 * already paid for is drawn again for nothing. A map that didn't fail answers as it is.
 */
export async function retryMindMap({
  clientKey,
  id,
}: MindMapRetryInput & { id: string }): Promise<MindMapRequestResult | { status: "notFound" }> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const row = await prisma.learnerMindMap.findFirst({
    include: ownMapInclude,
    where: { id, userId: viewer.userId },
  });

  if (!row) {
    return { status: "notFound" };
  }

  const mindMap = await toOwnMindMapView({ row });

  if (mindMap.status !== "failed") {
    const onboardingMissions = await loadOnboardingMissionsView({ userId: viewer.userId });
    return { mindMap, onboardingMissions, status: "ready" };
  }

  const own = await findOwnSources({
    origin: "upload",
    sourceIds: row.sourceIds,
    userId: viewer.userId,
  });

  if (own.unresolved.length > 0) {
    return { sourceIds: own.unresolved, status: "materialUnavailable" };
  }

  const sent: SentRequest = {
    clientKey,
    inputHash: row.inputHash,
    language: row.language,
    sourceIds: own.resolved,
    words: row.words,
  };

  return submitRequest({ sent, viewer });
}
