import { tables } from "@zoonk/db";

const { sources } = tables;

/** What a write returns of a source: all of it but its text, which can be a whole book. */
export const SOURCE_COLUMNS = {
  blobUrl: sources.blobUrl,
  contentHash: sources.contentHash,
  createdAt: sources.createdAt,
  fetchedAt: sources.fetchedAt,
  hasReadableText: sources.hasReadableText,
  id: sources.id,
  identityKey: sources.identityKey,
  kind: sources.kind,
  language: sources.language,
  mimeType: sources.mimeType,
  nextCheckAt: sources.nextCheckAt,
  noticeFailures: sources.noticeFailures,
  organizationId: sources.organizationId,
  ownerId: sources.ownerId,
  publisher: sources.publisher,
  readState: sources.readState,
  readVersion: sources.readVersion,
  replacedById: sources.replacedById,
  reusePolicy: sources.reusePolicy,
  structure: sources.structure,
  title: sources.title,
  unnoticedChangedAt: sources.unnoticedChangedAt,
  unnoticedChanges: sources.unnoticedChanges,
  unnoticedFromHash: sources.unnoticedFromHash,
  unnoticedRevision: sources.unnoticedRevision,
  updatedAt: sources.updatedAt,
  url: sources.url,
  validUntil: sources.validUntil,
  visibility: sources.visibility,
};
