import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { decodeRouteParam } from "../../navigation/decode-route-param";
import { fetchDocument, toSourceUrl } from "./fetch-document";
import { findGuestMaterialBound } from "./guest-material-bounds";
import { type ParsedDocument, hashDocument, parseDocument } from "./parse-document";
import { matchesSourceImageSignature } from "./source-image-signature";
import { MAX_PASTED_TEXT_LENGTH, isSourceUploadContentType } from "./source-limits";
import { readUploadedBlob } from "./upload-blob";

export type UploadRead =
  | { fileName?: string | null; kind: "file"; pathname: string }
  | { kind: "link"; url: string }
  | { kind: "text"; text: string };

export type UploadContent = {
  blobUrl: string | null;
  contentType: string;
  parsed: ParsedDocument;
  linkedPdf?: Uint8Array;
  hash: string;
  url?: string;
};

const LINK_CONTENT_TYPES = new Set(["application/pdf", "text/html", "text/markdown", "text/plain"]);

const UPLOAD_ID_PREFIX = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}-/iu;

function getTitleFromUrl(value: string): string {
  const url = new URL(value);
  const path = decodeRouteParam(url.pathname).replace(/\/+$/u, "");

  return `${url.hostname.replace(/^www\./u, "")}${path}`;
}

export function getDefaultTitle(input: UploadRead): string {
  switch (input.kind) {
    case "file":
      return getTitleFromFileName(input.fileName?.trim() || getPathnameFileName(input.pathname));
    case "link":
      return URL.canParse(input.url) ? getTitleFromUrl(input.url) : input.url;
    case "text":
      return "";
    default:
      return "";
  }
}

/** Files uploaded before their name was sent kept it in the path, after their id. */
function getPathnameFileName(pathname: string): string {
  return (pathname.split("/").at(-1) ?? pathname).replace(UPLOAD_ID_PREFIX, "");
}

function getTitleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/u, "");
}

export type ReadContent =
  | { content: UploadContent; status: "ready" }
  | { status: "notFound" }
  | { status: "unsupported" };

function readPastedText(text: string): ReadContent {
  const trimmed = text.trim();

  // Refused whole: a cut text would read as the learner's whole material.
  if (!trimmed || trimmed.length > MAX_PASTED_TEXT_LENGTH) {
    return { status: "unsupported" };
  }

  const bytes = new TextEncoder().encode(trimmed);

  return {
    content: {
      blobUrl: null,
      contentType: "text/plain",
      hash: hashDocument({ bytes, text: trimmed }),
      parsed: { images: [], pages: null, text: trimmed },
    },
    status: "ready",
  };
}

async function readLinkedPage(url: string): Promise<ReadContent> {
  const { data: fetched, error: fetchError } = await safeAsync(() => fetchDocument(url));

  if (fetchError) {
    logWarning("A learner's link couldn't be fetched", fetchError.name);
    return { status: "notFound" };
  }

  const { contentType } = fetched;

  if (!LINK_CONTENT_TYPES.has(contentType)) {
    return { status: "unsupported" };
  }

  const { data: parsed, error } = await safeAsync(() =>
    parseDocument({ bytes: fetched.bytes, charset: fetched.charset, contentType }),
  );

  if (error) {
    logWarning("A learner's linked page couldn't be parsed", error.name);
  }

  if (!parsed?.text?.trim() && !parsed?.visualPages) {
    return { status: "unsupported" };
  }

  return {
    content: {
      blobUrl: null,
      contentType,
      hash: hashDocument({ bytes: fetched.bytes, ...parsed }),
      parsed,
      ...(parsed.visualPages && { linkedPdf: fetched.bytes }),
      url: fetched.url,
    },
    status: "ready",
  };
}

export async function readUploadedFile(pathname: string): Promise<ReadContent> {
  const blob = await readUploadedBlob(pathname);

  if (!blob) {
    return { status: "notFound" };
  }

  if (!isSourceUploadContentType(blob.contentType)) {
    return { status: "unsupported" };
  }

  if (blob.contentType.startsWith("image/") && !matchesSourceImageSignature(blob)) {
    return { status: "unsupported" };
  }

  const { data: parsed, error } = await safeAsync(() =>
    parseDocument({ bytes: blob.bytes, contentType: blob.contentType, forUpload: true }),
  );

  if (error) {
    logWarning("A learner's upload couldn't be parsed", { contentType: blob.contentType, error });
    return { status: "unsupported" };
  }

  return {
    content: {
      blobUrl: blob.url,
      contentType: blob.contentType,
      hash: hashDocument({ bytes: blob.bytes, ...parsed }),
      parsed,
    },
    status: "ready",
  };
}

/** Identify a replay before claiming an upload. Only pasted words can be read without admission. */
export function prepareUpload({
  guest,
  input,
  learner: { organizationId, userId },
}: {
  guest: boolean;
  input: UploadRead;
  learner: LearnerScope;
}) {
  // A page or text sent on a company's site isn't a replay of one sent elsewhere.
  const sentBy = organizationId ? `${userId}:${organizationId}` : userId;

  if (input.kind === "file") {
    return {
      key: input.pathname,
      read: () => readUploadedFile(input.pathname),
      status: "ready" as const,
    };
  }

  if (input.kind === "link") {
    const url = toSourceUrl(input.url);

    return url
      ? { key: `${sentBy}:${url}`, read: () => readLinkedPage(url), status: "ready" as const }
      : { status: "unsupported" as const };
  }

  const pasted = readPastedText(input.text);

  if (pasted.status !== "ready") {
    return pasted;
  }

  const bound = guest ? findGuestMaterialBound(pasted.content.parsed) : null;

  return bound
    ? { bound, status: "guestBounds" as const }
    : { key: `${sentBy}:${pasted.content.hash}`, read: () => pasted, status: "ready" as const };
}
