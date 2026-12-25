import "server-only";
import { createHash } from "node:crypto";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { logWarning } from "@zoonk/utils/logger";
import { type OfficeContentNode, type OfficeParserAST, type SupportedFileType } from "officeparser";
import {
  type ArchiveMember,
  findOfficePackageType,
  isZipArchive,
  readArchiveMembers,
} from "./_utils/archive-members";
import { documentType } from "./_utils/document-type";
import { separatePdfTableNumbers } from "./_utils/pdf-table-numbers";
import { decodePage } from "./decode-page";
import { findPdfImagePages } from "./pdf-image-pages";
import {
  DATA_OFFICE_TYPES,
  PAGE_BREAK,
  SOURCE_READ_VERSION,
  type SourceTopic,
  isJsonDocumentType,
} from "./source-contract";
import {
  DOCX_CONTENT_TYPE,
  IMAGE_CONTENT_TYPES,
  PDF_CONTENT_TYPE,
  PPTX_CONTENT_TYPE,
  TEXT_CONTENT_TYPES,
} from "./source-limits";
import { hasWords } from "./source-read-status";

const MAX_EXTRACTED_TEXT_LENGTH = 500_000;

/** The consolidated Brazilian Constitution is about 1.06 million characters. */
const MAX_LAW_TEXT_LENGTH = 2_000_000;

const OFFICE_FILE_TYPES: Readonly<Record<string, SupportedFileType>> = {
  [DOCX_CONTENT_TYPE]: "docx",
  [PDF_CONTENT_TYPE]: "pdf",
  [PPTX_CONTENT_TYPE]: "pptx",
  "text/html": "html",
};

const DATA_OFFICE_FILE_TYPES: Readonly<Record<string, SupportedFileType>> = DATA_OFFICE_TYPES;

const MODEL_IMAGE_TYPES = new Set<string>(IMAGE_CONTENT_TYPES);

const PAGED_FILE_TYPES = new Set<SupportedFileType>(["pdf", "pptx"]);

const MAX_PAGE_CHUNK = 100_000;

export type DocumentImage = { data: string; mediaType: string };

export type ParsedDocument = {
  text: string | null;
  images: DocumentImage[];
  pages: number | null;
  visualPages?: number[];
};

function hashContent(content: Uint8Array | string): string {
  return createHash("sha256").update(content).digest("hex");
}

type DocumentContent = Pick<ParsedDocument, "text" | "visualPages"> & { bytes: Uint8Array };

export function hashDocument({ bytes, text, visualPages }: DocumentContent): string {
  return hashContent(!visualPages && text?.trim() ? text : bytes);
}

/** A law is read whole, so its text keeps more than an upload's. */
export function getMaxTextLength(topic?: SourceTopic | null): number {
  return topic === "regulation" ? MAX_LAW_TEXT_LENGTH : MAX_EXTRACTED_TEXT_LENGTH;
}

/** Page breaks at either end stay, so citations keep their page numbers. */
function trimAroundPageBreaks(text: string): string {
  const wordsStart = text.length - text.trimStart().length;
  const wordsEnd = text.trimEnd().length;
  const firstBreak = text.slice(0, wordsStart).indexOf(PAGE_BREAK);
  const lastBreak = text.slice(wordsEnd).lastIndexOf(PAGE_BREAK);

  return text.slice(firstBreak === -1 ? wordsStart : firstBreak, wordsEnd + lastBreak + 1);
}

/** PostgreSQL text cannot store NUL. */
function cleanText(text: string): string {
  return trimAroundPageBreaks(text.replaceAll("\u0000", ""));
}

function limitText({ maxLength, text }: { maxLength: number; text: string }): string {
  return cleanText(text).slice(0, maxLength);
}

export function isCutText(
  text: string | null,
  maxLength: number = MAX_EXTRACTED_TEXT_LENGTH,
): boolean {
  return text !== null && text.length >= maxLength;
}

function getPageNumber(node: OfficeParserAST["content"][number], position: number): number {
  const metadata = isJsonObject(node.metadata) ? node.metadata : {};
  const number = metadata.slideNumber ?? metadata.pageNumber;

  return typeof number === "number" ? number : position + 1;
}

/** How bytes become text. A change to it moves `SOURCE_READ_VERSION`. */
type Reading = {
  decodesCharset: boolean;
  dropsStruckText: boolean;
  data?: boolean;
  visuals?: "pdf" | "upload";
  maxLength: number;
  separatesPdfNumbers: boolean;
};

/** Official law sites strike through wording a later law revoked and keep it on the page. */
function toReading({
  topic,
  version = SOURCE_READ_VERSION,
}: {
  topic?: SourceTopic;
  version?: number;
}): Reading {
  return {
    data: topic === "data" || topic === "dataArtifact",
    decodesCharset: version >= 1,
    dropsStruckText: version >= 1 && topic === "regulation",
    maxLength: getMaxTextLength(version >= 1 ? topic : undefined),
    separatesPdfNumbers: version >= 2,
  };
}

function dropStruckText(node: OfficeContentNode): false | undefined {
  return node.formatting?.strikethrough ? false : undefined;
}

async function readText({
  ast,
  reading,
}: {
  ast: OfficeParserAST;
  reading: Reading;
}): Promise<string> {
  const { value } = await ast.to(
    "text",
    reading.dropsStruckText ? { onNode: dropStruckText } : undefined,
  );

  return value;
}

function countPages(ast: OfficeParserAST): number | null {
  const pages = ast.content
    .filter((node) => node.type === "page" || node.type === "slide")
    .map((node, position) => getPageNumber(node, position));

  return pages.length > 0 ? Math.max(...pages) : null;
}

async function readPagedText({
  ast,
  fileType,
}: {
  ast: OfficeParserAST;
  fileType: SupportedFileType;
}): Promise<string> {
  const { value: chunks } = await ast.to("chunks", {
    chunksConfig: {
      maxChunkSize: MAX_PAGE_CHUNK,
      splitBy: fileType === "pptx" ? "slide" : "page",
      strategy: "document-structure",
    },
  });

  const byPage = Map.groupBy(
    chunks.filter((chunk) => chunk.text.trim()),
    (chunk) => chunk.metadata.slideNumber ?? chunk.metadata.pageNumber ?? 1,
  );

  return Array.from({ length: countPages(ast) ?? 1 }, (_, index) =>
    (byPage.get(index + 1) ?? []).map((chunk) => chunk.text.trim()).join("\n"),
  ).join(PAGE_BREAK);
}

/**
 * A few hundred kilobytes of zip can unpack to gigabytes and take the worker with them; 64 MB
 * holds any table or document a learner reads, and the parse fails instead.
 */
const MAX_UNPACKED_BYTES = 67_108_864;

export const OFFICE_LIMITS = { decompressionLimits: { maxUncompressedBytes: MAX_UNPACKED_BYTES } };
async function parseOfficeDocument({
  bytes,
  fileType,
  reading,
}: {
  bytes: Uint8Array;
  fileType: SupportedFileType;
  reading: Reading;
}): Promise<ParsedDocument> {
  const needsPdfGeometry = fileType === "pdf" && reading.separatesPdfNumbers;
  const { parseOffice } = await import("officeparser");

  const ast = await parseOffice(Buffer.from(bytes), {
    ...OFFICE_LIMITS,
    extractAttachments: fileType === "docx" || fileType === "pptx",
    fileType,
    ignoreComments: true,
    ignorePageGeometry: !needsPdfGeometry,
  });

  if (needsPdfGeometry) {
    ast.content.forEach(separatePdfTableNumbers);
  }

  const text = PAGED_FILE_TYPES.has(fileType)
    ? await readPagedText({ ast, fileType })
    : await readText({ ast, reading });

  const clean = cleanText(text);

  const visualPages =
    reading.visuals && fileType === "pdf" && !isCutText(clean, reading.maxLength)
      ? await findPdfImagePages({ bytes, text: clean })
      : [];

  return {
    images: ast.attachments
      .filter((attachment) => MODEL_IMAGE_TYPES.has(attachment.mimeType))
      .map((attachment) => ({ data: attachment.data, mediaType: attachment.mimeType })),
    pages: countPages(ast),
    text: clean.slice(0, reading.maxLength),
    ...(visualPages.length > 0 && { visualPages }),
  };
}

type DocumentBytes = {
  bytes: Uint8Array;
  /** The charset the response declared, for a fetched page. */
  charset?: string | null;
  contentType: string;
};

async function readArchiveMember({
  member,
  reading,
}: {
  member: ArchiveMember;
  reading: Reading;
}): Promise<string | null> {
  const { data, error } = await safeAsync(() =>
    readDocument({ bytes: member.bytes, contentType: member.contentType, reading }),
  );

  if (error) {
    logWarning("An archive member couldn't be read, so it's skipped", error.name);
  }

  return data && hasWords(data.text) ? `${member.name}\n${data.text}` : null;
}

async function readArchive({
  bytes,
  reading,
}: {
  bytes: Uint8Array;
  reading: Reading;
}): Promise<ParsedDocument> {
  const members: string[] = [];
  let length = 0;

  // One member at a time, so an archive of Office files never has two of them expanding at once,
  // and none past the text a source keeps.
  for (const member of readArchiveMembers(bytes)) {
    if (length >= reading.maxLength) {
      break;
    }

    // oxlint-disable-next-line no-await-in-loop -- Each member is read after the last one.
    const text = await readArchiveMember({ member, reading });

    if (text) {
      members.push(text);
      length += text.length + PAGE_BREAK.length;
    }
  }

  const text = limitText({ maxLength: reading.maxLength, text: members.join(PAGE_BREAK) });

  return { images: [], pages: text ? text.split(PAGE_BREAK).length : null, text: text || null };
}

async function readDocument({
  bytes,
  charset,
  contentType,
  reading,
}: DocumentBytes & { reading: Reading }): Promise<ParsedDocument> {
  const type = documentType({ bytes, contentType });
  const fileType = OFFICE_FILE_TYPES[type] ?? (reading.data ? DATA_OFFICE_FILE_TYPES[type] : null);

  if (fileType === "html" || fileType === "csv") {
    const page = reading.decodesCharset
      ? Buffer.from(decodePage({ bytes, charset, isHtml: fileType === "html" }))
      : bytes;

    return parseOfficeDocument({ bytes: page, fileType, reading });
  }

  if (fileType) {
    return parseOfficeDocument({ bytes, fileType, reading });
  }

  if (
    TEXT_CONTENT_TYPES.some((textType) => textType === type) ||
    (reading.data && isJsonDocumentType(type))
  ) {
    const text = reading.decodesCharset
      ? decodePage({ bytes, charset, isHtml: false })
      : new TextDecoder().decode(bytes);

    return { images: [], pages: null, text: limitText({ maxLength: reading.maxLength, text }) };
  }

  if (MODEL_IMAGE_TYPES.has(type)) {
    return {
      images: [],
      pages: null,
      text: null,
      ...(reading.visuals === "upload" && { visualPages: [0] }),
    };
  }

  if (isZipArchive(bytes)) {
    const office = findOfficePackageType(bytes);

    return office
      ? parseOfficeDocument({ bytes, fileType: office, reading })
      : readArchive({ bytes, reading: { ...reading, visuals: undefined } });
  }

  throw new Error(`Unsupported document type: ${type}`);
}

export function parseDocument({
  forUpload,
  topic,
  ...document
}: DocumentBytes & { forUpload?: boolean; topic?: SourceTopic }): Promise<ParsedDocument> {
  return readDocument({
    ...document,
    reading: { ...toReading({ topic }), visuals: forUpload ? "upload" : "pdf" },
  });
}

/**
 * When the saved reader produces the saved hash, the difference comes from the reader upgrade.
 */
export async function hashPreviousReading({
  document,
  topic,
  version,
}: {
  document: DocumentBytes;
  topic?: SourceTopic;
  version: number;
}): Promise<string> {
  const parsed = await readDocument({
    ...document,
    reading: toReading({ topic: version === 0 ? undefined : topic, version }),
  });

  return hashContent(parsed.text || document.bytes);
}
