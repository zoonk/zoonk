import "server-only";
import { del, get, put, setTtl } from "@vercel/blob";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { getPrivateBlobPathname, isFileInFolder } from "@zoonk/utils/user-blobs";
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

function isInFolder(url: string, folder: string): boolean {
  const pathname = getPrivateBlobPathname(url);
  return pathname !== null && isFileInFolder({ folder, pathname });
}

/** One that this company's people put there. An address is a claim, whoever sends it. */
export function isProofFile(organizationId: string, url: string): boolean {
  return isInFolder(url, getCompanyFolder(organizationId));
}

/** One that this person put there. */
export function isOwnProofFile(
  person: { organizationId: string; personId: string },
  url: string,
): boolean {
  return isInFolder(url, getPersonFolder(person));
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

/** Puts a photo or a PDF in our private storage, for a day, until something records it. */
export async function storeProofFile({
  bytes,
  company,
  type,
  whose,
}: {
  bytes: Uint8Array;
  company: string;
  type: string;
  /** The company's, or the person's own. */
  whose: "company" | "person";
}): Promise<StoredProofFile> {
  if (bytes.byteLength > MAX_PROOF_FILE_BYTES) {
    return { reason: "tooLarge", status: "refused" };
  }

  if (!isProofFileType(type) || !isWhatItSays(bytes, type)) {
    return { reason: "wrongType", status: "refused" };
  }

  const asked =
    whose === "company"
      ? await runTeamsCapability({ capability: seeProofFolder, company, sent: {} })
      : await runOwnCapability({ capability: seeMyProofFolder, company, sent: {} });

  if (asked.status !== "ready") {
    return asked;
  }

  const { folder } = folderSchema.parse(asked.data);

  const { url } = await put(
    `${folder}${crypto.randomUUID()}.${EXTENSIONS[type]}`,
    Buffer.from(bytes),
    {
      access: "private",
      addRandomSuffix: false,
      contentType: type,
      ttlDays: UNRECORDED_DAYS,
      ...getPrivateBlobStore(),
    },
  );

  return { status: "ready", url };
}

/**
 * Runs a change that records a file. The file is kept first, so what a record names can't expire, and goes at
 * once when the change is refused.
 */
export async function recordWithFile<Answer extends { status: string }>(
  { isInFolder: isTheirs, url }: { isInFolder: boolean; url: string | undefined },
  change: () => Promise<Answer>,
): Promise<Answer> {
  if (!url || !isTheirs) {
    return change();
  }

  await setTtl(url, { ttlDays: null, ...getPrivateBlobStore() });
  const answer = await change();

  if (answer.status !== "ready") {
    await del(url, getPrivateBlobStore());
  }

  return answer;
}

/** The bytes of a file a record names. Whoever calls it has checked that this person may open that record. */
export async function openProofFile(url: string) {
  const pathname = getPrivateBlobPathname(url);

  if (!pathname) {
    return null;
  }

  const file = await get(pathname, { access: "private", ...getPrivateBlobStore() });
  return file?.stream ? { contentType: file.blob.contentType, stream: file.stream } : null;
}
