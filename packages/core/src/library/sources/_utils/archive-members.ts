import { type UnzipFileInfo, unzipSync } from "fflate";
import {
  DOCX_CONTENT_TYPE,
  MAX_SOURCE_UPLOAD_BYTES,
  PDF_CONTENT_TYPE,
  PPTX_CONTENT_TYPE,
} from "../source-limits";

const MAX_ARCHIVE_ENTRIES = 1000;

const ZIP_SIGNATURE = "PK\u0003\u0004";

const STORED = 0;
const DEFLATED = 8;

const MEMBER_CONTENT_TYPES: Readonly<Record<string, string>> = {
  docx: DOCX_CONTENT_TYPE,
  htm: "text/html",
  html: "text/html",
  md: "text/markdown",
  pdf: PDF_CONTENT_TYPE,
  pptx: PPTX_CONTENT_TYPE,
  txt: "text/plain",
};

export type ArchiveMember = { bytes: Uint8Array; contentType: string; name: string };

export function isZipArchive(bytes: Uint8Array): boolean {
  return new TextDecoder().decode(bytes.subarray(0, ZIP_SIGNATURE.length)) === ZIP_SIGNATURE;
}

const OFFICE_PACKAGE_PARTS = { docx: "word/document.xml", pptx: "ppt/presentation.xml" } as const;

/** What a ZIP holds, with nothing in it unpacked. */
export function listArchiveNames(bytes: Uint8Array): ReadonlySet<string> {
  let entries = 0;
  const names = new Set<string>();

  unzipSync(bytes, {
    filter: (entry) => {
      names.add(entry.name);
      entries += 1;

      if (entries > MAX_ARCHIVE_ENTRIES) {
        throw new Error(`The archive has more than ${MAX_ARCHIVE_ENTRIES} entries.`);
      }

      return false;
    },
  });

  return names;
}

/** A Word or PowerPoint file is a ZIP too, which a server can send as any binary type. */
export function findOfficePackageType(bytes: Uint8Array): "docx" | "pptx" | null {
  const names = listArchiveNames(bytes);
  const [type] = Object.entries(OFFICE_PACKAGE_PARTS).find(([, part]) => names.has(part)) ?? [];
  return type === "docx" || type === "pptx" ? type : null;
}

function getMemberContentType(name: string): string | undefined {
  const extension = /\.(?<extension>[^./]+)$/u.exec(name)?.groups?.extension;
  return extension ? MEMBER_CONTENT_TYPES[extension.toLowerCase()] : undefined;
}

/** A stored member is copied at its compressed size, whatever size it declares. */
function getMemberSize(entry: UnzipFileInfo): number {
  return Math.max(entry.size, entry.originalSize);
}

function isReadableEntry(entry: UnzipFileInfo): boolean {
  return (
    getMemberContentType(entry.name) !== undefined &&
    (entry.compression === STORED || entry.compression === DEFLATED) &&
    getMemberSize(entry) <= MAX_SOURCE_UPLOAD_BYTES
  );
}

function sumSizes(entries: UnzipFileInfo[]): number {
  return entries.reduce((sum, entry) => sum + getMemberSize(entry), 0);
}

/**
 * fflate reads a name without the UTF-8 flag as Latin-1. Russian archives write those names in
 * CP866, which leaves C1 control characters no real name has.
 */
function readMemberName(name: string): string {
  const bytes = Buffer.from(name, "latin1");

  if (bytes.toString("latin1") !== name) {
    return name;
  }

  const utf8 = new TextDecoder().decode(bytes);

  if (!utf8.includes("\uFFFD")) {
    return utf8;
  }

  return /[\u0080-\u009F]/u.test(name) ? new TextDecoder("ibm866").decode(bytes) : name;
}

/**
 * The members a source reader can read, in archive order: nested archives, folders and other
 * files are skipped, and so is a member that would take the archive past the size budget.
 */
export function readArchiveMembers(bytes: Uint8Array): ArchiveMember[] {
  const entries: UnzipFileInfo[] = [];
  const kept: UnzipFileInfo[] = [];

  const files = unzipSync(bytes, {
    filter: (entry) => {
      if (entries.push(entry) > MAX_ARCHIVE_ENTRIES) {
        throw new Error(`The archive has more than ${MAX_ARCHIVE_ENTRIES} entries.`);
      }

      if (!isReadableEntry(entry) || sumSizes([...kept, entry]) > MAX_SOURCE_UPLOAD_BYTES) {
        return false;
      }

      kept.push(entry);
      return true;
    },
  });

  return [...new Set(kept.map((entry) => entry.name))].flatMap((name) => {
    const data = files[name];
    const contentType = getMemberContentType(name);
    return data && contentType ? [{ bytes: data, contentType, name: readMemberName(name) }] : [];
  });
}
