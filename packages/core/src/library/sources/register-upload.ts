import "server-only";
import { randomUUID } from "node:crypto";
import { type Source, type TransactionClient, prisma } from "@zoonk/db";
import { buildSourceIdentityKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { isUuid } from "@zoonk/utils/uuid";
import { claimUsage } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getSession } from "../../users/get-session";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { getUploadClaimId, isOwnUploadPathname } from "./create-upload-token";
import { toSourceUrl } from "./fetch-document";
import { type GuestMaterialBound, findGuestMaterialBound } from "./guest-material-bounds";
import { type AdoptedUpload, linkUpload } from "./link-upload";
import { type UploadContent, type UploadRead, getDefaultTitle, readUpload } from "./read-upload";
import { SOURCE_READ_VERSION, type SourceStructure } from "./source-contract";
import { hasWords, withSourceReadStatus } from "./source-read-status";
import { deleteUploadedBlob, keepUploadedBlob } from "./upload-blob";

type UploadedSource = ReturnType<typeof withSourceReadStatus<Omit<Source, "extractedText">>>;

export type SourceUploadInput = {
  goalId?: string | null;
  language: string;
  title?: string | null;
} & UploadRead;

export type SourceUploadResult =
  | { status: "unauthorized" }
  | { status: "invalidPathname" }
  | { status: "notFound" }
  | { status: "unsupported" }
  | { bound: GuestMaterialBound; status: "guestBounds" }
  | RefusedUsage
  | { checkVisibility: boolean; source: UploadedSource; status: "ready" };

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
        : libraryRowsVisibleTo(userId)),
      contentHash: content.hash,
    },
  });
}

async function hasUploaded({ hash, userId }: { hash: string; userId: string }): Promise<boolean> {
  const uploads = await prisma.learnerSource.count({
    where: { origin: "upload", source: { contentHash: hash }, userId },
  });

  return uploads > 0;
}

async function getOwnGoalId({ goalId, userId }: { goalId?: string | null; userId: string }) {
  if (!goalId || !isUuid(goalId)) {
    return null;
  }

  const goal = await prisma.goal.findFirst({ select: { id: true }, where: { id: goalId, userId } });

  return goal?.id ?? null;
}

function getUploadStructure({ parsed }: UploadContent): SourceStructure {
  return {
    images: parsed.images.length,
    pages: parsed.pages,
    topic: null,
    ...(parsed.visualPages && {
      ...(hasWords(parsed.text) && { mixedPdf: true }),
      visualPages: parsed.visualPages,
    }),
  };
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
        structure: getUploadStructure(content),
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

type UsageRefusal = RefusedUsage | { status: "unauthorized" };

async function claimUpload(targetId: string): Promise<UsageRefusal | null> {
  const decision = await claimUsage({ kind: "upload", targetId });

  return decision.status === "allowed" ? null : decision;
}

function getSentUploadId({ input, userId }: { input: UploadRead; userId: string }) {
  if (input.kind === "file") {
    return getUploadClaimId(input.pathname);
  }

  const url = input.kind === "link" ? toSourceUrl(input.url) : null;

  return url ? getUploadClaimId(`${userId}:${url}`) : null;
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
  claimId,
  content,
  input,
  uploadId,
  userId,
}: {
  /** Null when the request claimed its upload before reading it. */
  claimId: string | null;
  content: UploadContent;
  input: SourceUploadInput;
  uploadId: string;
  userId: string;
}): Promise<SourceUploadResult> {
  const [goalId, storedCopy, uploadedBefore] = await Promise.all([
    getOwnGoalId({ goalId: input.goalId, userId }),
    findStoredCopy({ content, userId }),
    hasUploaded({ hash: content.hash, userId }),
  ]);

  const refusal = claimId && !uploadedBefore ? await claimUpload(claimId) : null;

  if (refusal) {
    await removeUnusedBlob({ blobUrl: content.blobUrl, keptUrl: storedCopy?.blobUrl ?? null });
    return refusal;
  }

  const { created, source } = storedCopy
    ? { created: false, source: storedCopy }
    : await createPrivateSource({ content, input, userId });

  const adopt: AdoptedUpload | undefined =
    content.parsed.visualPages && source.ownerId === userId && source.readState === null
      ? {
          blobUrl: content.blobUrl,
          mimeType: content.contentType,
          structure: getUploadStructure(content),
        }
      : undefined;

  if (adopt?.blobUrl) {
    await keepUploadedBlob(adopt.blobUrl);
  }

  const adopted = await linkUpload({
    goalId,
    sourceId: source.id,
    uploadId,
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
}): Promise<SourceUploadResult | null> {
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

export async function registerSourceUpload(input: SourceUploadInput): Promise<SourceUploadResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (input.kind === "file" && !isOwnUploadPathname({ pathname: input.pathname, userId })) {
    return { status: "invalidPathname" };
  }

  const sentId = getSentUploadId({ input, userId });
  const sentBefore = sentId ? await answerSentUpload({ input, uploadId: sentId, userId }) : null;

  if (sentBefore) {
    return sentBefore;
  }

  // Each download of a link takes its own claim, so one claim never pays for two downloads. A file
  // was claimed when its upload was signed.
  const refusal = input.kind === "link" && sentId ? await claimUpload(randomUUID()) : null;

  if (refusal) {
    return refusal;
  }

  const read = await readUpload(input);

  if (read.status !== "ready") {
    return read;
  }

  const bound = session.user.isAnonymous ? findGuestMaterialBound(read.content.parsed) : null;

  if (bound) {
    await removeUnusedBlob({ blobUrl: read.content.blobUrl, keptUrl: null });
    return { bound, status: "guestBounds" };
  }

  const uploadId = sentId ?? getUploadClaimId(`${userId}:${read.content.hash}`);
  const sent = sentId ? null : await answerSentUpload({ input, uploadId, userId });

  // Pasted text costs nothing to read or keep, so only a guest's takes an upload: a guest has none,
  // so it's refused as uploads are, asking for an account.
  const claimsUpload = input.kind === "file" || (input.kind === "text" && session.user.isAnonymous);
  const claimId = claimsUpload ? uploadId : null;

  return sent ?? storeUpload({ claimId, content: read.content, input, uploadId, userId });
}
