import "server-only";
import { del, get, put, setTtl } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import {
  getPrivateBlobPathname,
  getUserBlobFolders,
  isFileInFolder,
} from "@zoonk/utils/user-blobs";
import { z } from "zod";
import { matchesSourceImageSignature } from "../../library/sources/source-image-signature";
import { defineOwnRead, defineTeamsRead } from "../access/define-teams-capability";
import { runOwnCapability } from "../access/run-own-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { type Outcome } from "../access/teams-answer";

/** Under the platform's limit for a request, so a photo is made smaller before it's sent. */
const MAX_MEGABYTES = 4;
const BYTES_PER_MEGABYTE = 1024 * 1024;
export const MAX_PROOF_FILE_BYTES = MAX_MEGABYTES * BYTES_PER_MEGABYTE;

const EXTENSIONS = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

type ProofFileType = keyof typeof EXTENSIONS;

/** One nobody records expires by itself. */
const UNRECORDED_DAYS = 1;

function isProofFileType(type: string): type is ProofFileType {
  return Object.hasOwn(EXTENSIONS, type);
}

const PDF_HEADER = Buffer.from("%PDF-");

/** What a file says it is comes from whoever sent it, so its first bytes are asked. */
function isWhatItSays(bytes: Uint8Array, type: ProofFileType): boolean {
  return type === "application/pdf"
    ? PDF_HEADER.equals(bytes.subarray(0, PDF_HEADER.length))
    : matchesSourceImageSignature({ bytes, contentType: type });
}

function getCompanyFolder(organizationId: string): string {
  return `teams/${organizationId}/`;
}

function getPersonFolder({
  organizationId,
  personId,
}: {
  organizationId: string;
  personId: string;
}) {
  return `teams-people/${organizationId}-${personId}/`;
}

/** Where all of a company's private files are: what its people sent, its documents and its pictures. */
export function listCompanyFolders(organizationId: string): string[] {
  return [
    getCompanyFolder(organizationId),
    `teams-people/${organizationId}-`,
    ...getUserBlobFolders(organizationId),
  ];
}

const FILE_HOST = "https://files.private.blob.vercel-storage.com";

/**
 * The one way a file in this folder is written, or null for anything else. Another host, a query or an escaped
 * letter would name the same file by other words, and a record compares words.
 */
function toFileIn(folder: string, url: string): string | null {
  const pathname = getPrivateBlobPathname(url);
  return pathname && isFileInFolder({ folder, pathname }) ? `${FILE_HOST}/${pathname}` : null;
}

/** One that this company's people put there, as records name it. An address is a claim, whoever sends it. */
export function toProofFile(organizationId: string, url: string): string | null {
  return toFileIn(getCompanyFolder(organizationId), url);
}

/** One that this person put there, as records name it. */
export function toOwnProofFile(
  person: { organizationId: string; personId: string },
  url: string,
): string | null {
  return toFileIn(getPersonFolder(person), url);
}

const folderSchema = z.object({ folder: z.string() });

/** Where whoever leads may put the photo of a sheet. */
export const seeProofFolder = defineTeamsRead({
  input: z.strictObject({}),
  name: "seeProofFolder",
  needs: "leads",
  output: folderSchema,
  reach: "company",
  run: async ({ actor }) => ({ folder: getCompanyFolder(actor.organizationId) }),
  tool: false,
});

/** Where somebody may put a certificate of their own. */
export const seeMyProofFolder = defineOwnRead({
  input: z.strictObject({}),
  name: "seeMyProofFolder",
  output: folderSchema,
  run: async ({ actor }) => ({ folder: getPersonFolder(actor) }),
});

export type StoredProofFile =
  | { status: "ready"; url: string }
  | { status: "refused"; reason: "tooLarge" | "wrongType" }
  | Exclude<Outcome, { status: "ready" }>;

type Whose = {
  company: string;
  /** The company's, or the person's own. */
  whose: "company" | "person";
};

/** Where this person may put a file, asked before any byte of theirs is kept. */
async function askFolder({
  company,
  whose,
}: Whose): Promise<{ folder: string; status: "ready" } | Exclude<Outcome, { status: "ready" }>> {
  const asked =
    whose === "company"
      ? await runTeamsCapability({ capability: seeProofFolder, company, sent: {} })
      : await runOwnCapability({ capability: seeMyProofFolder, company, sent: {} });

  return asked.status === "ready"
    ? { folder: folderSchema.parse(asked.data).folder, status: "ready" }
    : asked;
}

/** Puts a photo or a PDF in our private storage, for a day, until something records it. */
export async function storeProofFile({
  bytes,
  type,
  ...whose
}: Whose & { bytes: Uint8Array; type: string }): Promise<StoredProofFile> {
  if (bytes.byteLength > MAX_PROOF_FILE_BYTES) {
    return { reason: "tooLarge", status: "refused" };
  }

  if (!isProofFileType(type) || !isWhatItSays(bytes, type)) {
    return { reason: "wrongType", status: "refused" };
  }

  const asked = await askFolder(whose);

  if (asked.status !== "ready") {
    return asked;
  }

  const pathname = `${asked.folder}${crypto.randomUUID()}.${EXTENSIONS[type]}`;

  await put(pathname, Buffer.from(bytes), {
    access: "private",
    addRandomSuffix: false,
    contentType: type,
    ttlDays: UNRECORDED_DAYS,
    ...getPrivateBlobStore(),
  });

  return { status: "ready", url: `${FILE_HOST}/${pathname}` };
}

function toPathname(url: string): string {
  const pathname = getPrivateBlobPathname(url);

  if (!pathname) {
    throw new Error("A proof's file is always in our private storage.");
  }

  return pathname;
}

/**
 * Keeps for good a file this person may have put there, before the change that records it, so what a record names
 * can't expire. A change that's refused deletes nothing: whoever sends an address may be sending the one of a
 * sheet that's recorded already.
 */
export async function keepSentFile({ url, ...whose }: Whose & { url: string }): Promise<boolean> {
  const asked = await askFolder(whose);
  const file = asked.status === "ready" ? toFileIn(asked.folder, url) : null;

  if (!file) {
    return false;
  }

  await setTtl(toPathname(file), { ttlDays: null, ...getPrivateBlobStore() });
  return true;
}

/** For the photo of a certificate that was turned down, once the change that forgot it is saved. */
export async function removeUnusedFile(url: string): Promise<void> {
  await del(toPathname(url), getPrivateBlobStore());
}

/** The bytes of a file a record names. Whoever calls it has checked that this person may open that record. */
export async function openProofFile(url: string) {
  const file = await get(toPathname(url), { access: "private", ...getPrivateBlobStore() });
  return file?.stream ? { contentType: file.blob.contentType, stream: file.stream } : null;
}
