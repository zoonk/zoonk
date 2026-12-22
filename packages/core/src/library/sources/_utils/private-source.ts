import "server-only";
import { type Source, type TransactionClient, prisma } from "@zoonk/db";
import { buildSourceIdentityKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { type LearnerScope } from "../../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";
import { givenTo } from "../own-sources";
import { type UploadContent, getDefaultTitle } from "../read-upload";
import { type SourceUploadInput } from "../register-upload";
import { SOURCE_READ_VERSION } from "../source-contract";
import { keepUploadedBlob } from "../upload-blob";
import { documentStructure } from "./page-readings";

/** On a company's site, a copy they only have on zoonk.com is as if they had none. */
export function findStoredCopy({
  content,
  db = prisma,
  learner: { organizationId, userId },
}: {
  content: UploadContent;
  db?: TransactionClient;
  learner: LearnerScope;
}) {
  const own = {
    kind: "upload" as const,
    ownerId: userId,
    visibility: "private" as const,
    ...(organizationId && { learnerSources: { some: { ...givenTo(organizationId), userId } } }),
  };

  return db.source.findFirst({
    omit: { extractedText: true },
    orderBy: { createdAt: "asc" },
    where: {
      ...(content.parsed.visualPages ? own : { OR: [{ visibility: "public" as const }, own] }),
      contentHash: content.hash,
      organizationId: null,
    },
  });
}

export async function createPrivateSource({
  content,
  input,
  learner,
}: {
  content: UploadContent;
  input: SourceUploadInput;
  learner: LearnerScope;
}) {
  const { organizationId, userId } = learner;
  const contentKey = buildSourceIdentityKey({ contentHash: content.hash, url: null });

  const identityKey = scopeIdentityKey({
    key: organizationId ? `${contentKey}:${organizationId}` : contentKey,
    ownerId: userId,
  });

  const title = input.title?.trim() || getDefaultTitle(input);

  // Before the source points at the file, so no source is left with a file that expires.
  if (content.blobUrl) {
    await keepUploadedBlob(content.blobUrl);
  }

  return writeLearnerChange({ userId }, async (tx) => {
    const scanned = content.parsed.visualPages
      ? await findStoredCopy({ content, db: tx, learner })
      : null;

    const stored =
      scanned ??
      (await tx.source.findUnique({
        omit: { extractedText: true },
        where: { languageIdentity: { identityKey, language: input.language } },
      }));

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
