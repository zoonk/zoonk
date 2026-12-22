import "server-only";
import { randomUUID } from "node:crypto";
import { type Source, type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { buildSourceIdentityKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { isUuid } from "@zoonk/utils/uuid";
import { type RefusedUsage } from "../../entitlements/contract";
import { claimUploadRead, releaseUpload } from "../../entitlements/upload-usage";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type OnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-view";
import { trackFinishedMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { getLearnerSession } from "../../users/get-session";
import { ownedRowsVisibleTo } from "../_utils/library-visibility";
import { documentStructure } from "./_utils/page-readings";
import { getUploadClaimId, isOwnUploadPathname } from "./create-upload-token";
import { type GuestMaterialBound, findGuestMaterialBound } from "./guest-material-bounds";
import { type AdoptedUpload, linkUpload } from "./link-upload";
import { type UploadContent, type UploadRead, getDefaultTitle, prepareUpload } from "./read-upload";
import { SOURCE_READ_VERSION } from "./source-contract";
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

function findStoredCopy({
  content,
  db = prisma,
  userId,
}: {
  content: UploadContent;
  db?: TransactionClient;
  userId: string;
}) {
  return db.source.findFirst({
    omit: { extractedText: true },
    orderBy: { createdAt: "asc" },
    where: {
      ...(content.parsed.visualPages
        ? { kind: "upload", ownerId: userId, visibility: "private" }
        : ownedRowsVisibleTo(userId)),
      contentHash: content.hash,
      organizationId: null,
    },
  });
}

async function getOwnGoalId({ goalId, userId }: { goalId?: string | null; userId: string }) {
  if (!goalId || !isUuid(goalId)) {
    return null;
  }

  const goal = await prisma.goal.findFirst({ select: { id: true }, where: { id: goalId, userId } });

  return goal?.id ?? null;
}

async function createPrivateSource({
  content,
  input,
  userId,
}: {
  content: UploadContent;
  input: SourceUploadInput;
  userId: string;
}) {
  const identityKey = scopeIdentityKey({
    key: buildSourceIdentityKey({ contentHash: content.hash, url: null }),
    ownerId: userId,
  });

  const title = input.title?.trim() || getDefaultTitle(input);

  // Before the source points at the file, so no source is left with a file that expires.
  if (content.blobUrl) {
    await keepUploadedBlob(content.blobUrl);
  }

  return writeLearnerChange({ userId }, async (tx) => {
    const stored = content.parsed.visualPages
      ? await findStoredCopy({ content, db: tx, userId })
      : await tx.source.findUnique({
          omit: { extractedText: true },
          where: { languageIdentity: { identityKey, language: input.language } },
        });

    if (stored) {
      return unchanged({ created: false, source: stored });
    }

    const source = await tx.source.create({
      data: {
        blobUrl: content.blobUrl,
        contentHash: content.hash,
        extractedText: content.parsed.text,
        fetchedAt: new Date(),
        identityKey,
        kind: "upload",
        language: input.language,
        mimeType: content.contentType,
        ownerId: userId,
        readState: content.parsed.visualPages ? "owed" : null,
        readVersion: SOURCE_READ_VERSION,
        structure: documentStructure(content.parsed),
        title,
        url: content.url ?? null,
        visibility: "private",
      },
      omit: { extractedText: true },
    });

    await oweFollowUps({
      db: tx,
      followUps: getUploadFollowUps({ content, input, source }),
      userId,
    });

    return { created: true, source };
  });
}

/**
 * A scan is read; a file or a page is checked for a publisher's copy that reads the same. Pasted text
 * almost never has one, so it stays private unchecked.
 */
function getUploadFollowUps({
  content,
  input,
  source,
}: {
  content: UploadContent;
  input: SourceUploadInput;
  source: Pick<Source, "id">;
}) {
  if (content.parsed.visualPages) {
    return [{ input: { sourceId: source.id }, kind: "readUpload" as const }];
  }

  return input.kind === "text"
    ? []
    : [{ input: { sourceId: source.id }, kind: "checkUploadVisibility" as const }];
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
  recordId,
  uploadId,
  userId,
}: {
  content: UploadContent;
  input: SourceUploadInput;
  recordId: string | null;
  uploadId: string;
  userId: string;
}): Promise<StoredUpload> {
  const [goalId, storedCopy] = await Promise.all([
    getOwnGoalId({ goalId: input.goalId, userId }),
    findStoredCopy({ content, userId }),
  ]);

  const { created, source } = storedCopy
    ? { created: false, source: storedCopy }
    : await createPrivateSource({ content, input, userId });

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
    sourceId: source.id,
    uploadId,
    usage: recordId ? { contentHash: content.hash, recordId } : undefined,
    userId,
    visualReading: content.parsed.visualPages ? { adopt } : undefined,
  });

  const current =
    source.readState === "failed" || adopt
      ? await prisma.source.findUniqueOrThrow({
          omit: { extractedText: true },
          where: { id: source.id },
        })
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
  uploadId,
  userId,
}: {
  input: SourceUploadInput;
  uploadId: string;
  userId: string;
}): Promise<StoredUpload | null> {
  const upload = await prisma.sourceUpload.findFirst({
    include: { source: { omit: { extractedText: true } } },
    where: { id: uploadId, userId },
  });

  if (!upload) {
    return null;
  }

  const goalId = await getOwnGoalId({ goalId: input.goalId, userId });
  await linkUpload({ goalId, sourceId: upload.sourceId, uploadId, userId });

  return { checkVisibility: false, source: withSourceReadStatus(upload.source), status: "ready" };
}

async function registerOwnUpload({
  guest,
  input,
  userId,
}: {
  guest: boolean;
  input: SourceUploadInput;
  userId: string;
}): Promise<StoredUpload> {
  if (input.kind === "file" && !isOwnUploadPathname({ pathname: input.pathname, userId })) {
    return { status: "invalidPathname" };
  }

  const prepared = prepareUpload({ guest, input, userId });

  if (prepared.status !== "ready") {
    return prepared;
  }

  const uploadId = getUploadClaimId(prepared.key);
  const sent = await answerSentUpload({ input, uploadId, userId });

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

    return storeUpload({ content, input, recordId, uploadId, userId });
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
    registerOwnUpload({ guest, input, userId }),
  );

  if (result.status !== "ready") {
    return result;
  }

  return { ...result, onboardingMissions: await loadOnboardingMissionsView({ finished, userId }) };
}
