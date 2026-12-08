import {
  type SourceReadStatus,
  reusePolicySchema,
} from "@zoonk/core/library/sources/source-contract";
import { type Source, type SourceChangeNotice } from "@zoonk/db";

type SourceRow = Pick<
  Source,
  | "fetchedAt"
  | "id"
  | "kind"
  | "language"
  | "mimeType"
  | "publisher"
  | "reusePolicy"
  | "title"
  | "url"
  | "validUntil"
  | "visibility"
> & { readStatus: SourceReadStatus };

/** Stored JSON may predate the policy shape; such a policy reads as none. */
function toReusePolicy(value: unknown) {
  return reusePolicySchema.safeParse(value).data ?? null;
}

/** Storage details (its blob, identity key, hash and owner) stay on the server. */
export function toSourceResource(source: SourceRow) {
  return {
    fetchedAt: source.fetchedAt.toISOString(),
    id: source.id,
    kind: source.kind,
    language: source.language,
    mimeType: source.mimeType,
    publisher: source.publisher,
    readStatus: source.readStatus,
    reusePolicy: toReusePolicy(source.reusePolicy),
    title: source.title,
    url: source.url,
    validUntil: source.validUntil?.toISOString() ?? null,
    visibility: source.visibility,
  };
}

export function toChangeNoticeResource(notice: SourceChangeNotice) {
  return {
    createdAt: notice.createdAt.toISOString(),
    examBlueprintId: notice.examBlueprintId,
    fields: notice.fields,
    id: notice.id,
    message: notice.message,
    sourceId: notice.sourceId,
  };
}
