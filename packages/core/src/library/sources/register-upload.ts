import "server-only";
import { randomUUID } from "node:crypto";
import { type Source, prisma, related } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isUuid } from "@zoonk/utils/uuid";
import { type RefusedUsage } from "../../entitlements/contract";
import { claimUploadRead, releaseUpload } from "../../entitlements/upload-usage";
import { type LearnerScope, toLearnerScope } from "../../learner/_utils/learner-scope";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { type OnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-view";
import { trackFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { getLearnerSession } from "../../users/get-session";
import { documentStructure } from "./_utils/page-readings";
import { createPrivateSource, findStoredCopy } from "./_utils/private-source";
import { getUploadClaimId, isOwnUploadPathname } from "./create-upload-token";
import { type GuestMaterialBound, findGuestMaterialBound } from "./guest-material-bounds";
import { type AdoptedUpload, linkUpload } from "./link-upload";
import { type UploadContent, type UploadRead, prepareUpload } from "./read-upload";
import { SOURCE_COLUMNS } from "./source-columns";
import { withSourceReadStatus } from "./source-read-status";
import { deleteUploadedBlob, keepUploadedBlob, stagePdf } from "./upload-blob";

type UploadedSource = ReturnType<typeof withSourceReadStatus<Omit<Source, "extractedText">>>;

export type SourceUploadInput = {
  goalId?: string | null;
  language: string;
  title?: string | null;
} & UploadRead;

type StoredUpload =
  | { status: "unauthorized" }
  | { status: "invalidPathname" }
  | { status: "notFound" }
  | { status: "unsupported" }
  | { bound: GuestMaterialBound; status: "guestBounds" }
  | RefusedUsage
  | { checkVisibility: boolean; source: UploadedSource; status: "ready" };

export type SourceUploadResult =
  | Exclude<StoredUpload, { status: "ready" }>
  | (Extract<StoredUpload, { status: "ready" }> & {
      onboardingMissions: OnboardingMissionsView | null;
    });

async function getOwnGoalId({ goalId, userId }: { goalId?: string | null; userId: string }) {
  if (!goalId || !isUuid(goalId)) {
    return null;
  }

  const goal = await prisma.orm.public.Goal.where({ id: goalId, userId }).select("id").first();

  return goal?.id ?? null;
}

async function removeUnusedBlob({
  blobUrl,
  keptUrl,
}: {
  blobUrl: string | null;
  keptUrl: string | null;
}): Promise<void> {
  if (blobUrl && blobUrl !== keptUrl) {
    await deleteUploadedBlob(blobUrl);
  }
}

async function storeUpload({
  content,
  input,
  learner,
  recordId,
  uploadId,
}: {
  content: UploadContent;
  input: SourceUploadInput;
  learner: LearnerScope;
  recordId: string | null;
  uploadId: string;
}): Promise<StoredUpload> {
  const { userId } = learner;

  const [goalId, storedCopy] = await Promise.all([
    getOwnGoalId({ goalId: input.goalId, userId }),
    findStoredCopy({ content, learner }),
  ]);

  const { created, source } = storedCopy
    ? { created: false, source: storedCopy }
    : await createPrivateSource({ content, input, learner });

  const adopt: AdoptedUpload | undefined =
    content.parsed.visualPages && source.ownerId === userId && source.readState === null
      ? {
          blobUrl: content.blobUrl,
          mimeType: content.contentType,
          structure: documentStructure(content.parsed),
        }
      : undefined;

  if (adopt?.blobUrl) {
    await keepUploadedBlob(adopt.blobUrl);
  }

  const adopted = await linkUpload({
    goalId,
    learner,
    sourceId: source.id,
    uploadId,
    usage: recordId ? { contentHash: content.hash, recordId } : undefined,
    visualReading: content.parsed.visualPages ? { adopt } : undefined,
  });

  const current =
    source.readState === "failed" || adopt
      ? await prisma.orm.public.Source.where({ id: source.id })
          .select(...SOURCE_COLUMNS)
          .firstOrThrow()
      : source;

  await (adopted && adopt
    ? removeUnusedBlob({ blobUrl: source.blobUrl, keptUrl: content.blobUrl })
    : removeUnusedBlob({ blobUrl: content.blobUrl, keptUrl: current.blobUrl }));

  return {
    checkVisibility: created && source.readState === null && input.kind !== "text",
    source: withSourceReadStatus(current),
    status: "ready",
  };
}

/**
 * An upload sent again answers with the source it became: its file may be gone, and its text may
 * be stored nowhere once a shared copy moved to a newer edition.
 */
async function answerSentUpload({
  input,
  learner,
  uploadId,
}: {
  input: SourceUploadInput;
  learner: LearnerScope;
  uploadId: string;
}): Promise<StoredUpload | null> {
  const { userId } = learner;

  const upload = await prisma.orm.public.SourceUpload.where({ id: uploadId, userId })
    .select("sourceId")
    .include("source", (source) => source.select(...SOURCE_COLUMNS))
    .first();

  if (!upload) {
    return null;
  }

  const goalId = await getOwnGoalId({ goalId: input.goalId, userId });
  await linkUpload({ goalId, learner, sourceId: upload.sourceId, uploadId });

  return {
    checkVisibility: false,
    source: withSourceReadStatus(related(upload.source)),
    status: "ready",
  };
}

async function registerOwnUpload({
  guest,
  input,
  learner,
}: {
  guest: boolean;
  input: SourceUploadInput;
  learner: LearnerScope;
}): Promise<StoredUpload> {
  const { userId } = learner;

  if (input.kind === "file" && !isOwnUploadPathname({ pathname: input.pathname, userId })) {
    return { status: "invalidPathname" };
  }

  const prepared = prepareUpload({ guest, input, learner });

  if (prepared.status !== "ready") {
    return prepared;
  }

  const uploadId = getUploadClaimId(prepared.key);
  const sent = await answerSentUpload({ input, learner, uploadId });

  if (sent) {
    return sent;
  }

  const claim =
    input.kind === "text" && !guest
      ? null
      : await claimUploadRead({ targetId: input.kind === "file" ? uploadId : randomUUID() });

  if (claim && claim.status !== "allowed") {
    return claim;
  }

  const recordId = claim?.recordId ?? null;

  const { data, error } = await safeAsync(async (): Promise<StoredUpload> => {
    const read = await prepared.read();

    if (read.status !== "ready") {
      return read;
    }

    const bound =
      input.kind !== "text" && guest ? findGuestMaterialBound(read.content.parsed) : null;

    if (bound) {
      await removeUnusedBlob({ blobUrl: read.content.blobUrl, keptUrl: null });
      return { bound, status: "guestBounds" };
    }

    const content = read.content.linkedPdf
      ? { ...read.content, blobUrl: await stagePdf({ bytes: read.content.linkedPdf, userId }) }
      : read.content;

    return storeUpload({ content, input, learner, recordId, uploadId });
  });

  if (recordId && data?.status !== "ready") {
    await releaseUpload(recordId);
  }

  if (error) {
    throw error;
  }

  return data;
}

export async function registerSourceUpload(input: SourceUploadInput): Promise<SourceUploadResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const guest = session.user.isAnonymous === true;

  const owned = session.site && input.goalId ? await findOwnedGoal(input.goalId) : null;

  if (owned && owned.status !== "ready") {
    return { status: "notFound" };
  }

  const { finished, result } = await trackFinishedMissions(() =>
    registerOwnUpload({ guest, input, learner: toLearnerScope(session) }),
  );

  if (result.status !== "ready") {
    return result;
  }

  return { ...result, onboardingMissions: await loadOnboardingMissionsView({ finished, userId }) };
}
