import "server-only";
import { put } from "@vercel/blob";
import { type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { digestFile } from "../attachments/_utils/digest-file";
import { toCompanyFont } from "./company-fonts";
import { type CompanyFont } from "./draw-look";
import {
  FONT_TYPES,
  type FontFile,
  MOST_FONT_BYTES,
  MOST_FONT_FILES,
  fontFilesSchema,
} from "./look-contract";
import { type ReadFont, readFontFile } from "./read-font-file";

const REGULAR = 400;
const LONGEST_NAME = 60;

export type SentFont = {
  files: {
    bytes: Uint8Array;
    /** What its website asks it for, which a file says less exactly itself. */
    letters?: FontFile["letters"];
    weights?: FontFile["weights"];
  }[];
  /** What to call it. Its own name when it's left out. */
  name?: string;
};

export type FontProblem = "tooBig" | "tooMany" | "unreadable";

type OpenedFile = SentFont["files"][number] & { digest: string; read: ReadFont };

function openFile(file: SentFont["files"][number]): OpenedFile | null {
  const read = readFontFile(file.bytes);
  return read && { ...file, digest: digestFile(Buffer.from(file.bytes)), read };
}

const fromRegular = ({ read, weights = read.weights }: OpenedFile) =>
  Math.max(weights.from - REGULAR, REGULAR - weights.to, 0);

/** The same files sent again are the typeface that's already there. */
async function findSameFont(
  { digests, organizationId }: { digests: readonly string[]; organizationId: string },
  client: TransactionClient = db,
) {
  const rows = await client.query.brandFonts.findMany({ where: { organizationId } });

  return rows.find(({ files }) => {
    const kept = fontFilesSchema.parse(files).map(({ digest }) => digest);
    return kept.length === digests.length && kept.every((digest) => digests.includes(digest));
  });
}

async function keepFile({ file, organizationId }: { file: OpenedFile; organizationId: string }) {
  const { bytes, digest, letters = null, read, weights = read.weights } = file;
  const { format } = read;

  const { pathname } = await put(
    `fonts/${organizationId}/${crypto.randomUUID()}`,
    Buffer.from(bytes),
    {
      access: "private",
      addRandomSuffix: false,
      contentType: FONT_TYPES[format],
      ...getPrivateBlobStore(),
    },
  );

  return { digest, format, letters, pathname, weights } satisfies FontFile;
}

/** Keeps a typeface as it came, for the company's own pages alone. */
export async function keepFont({
  files,
  name,
  organizationId,
}: SentFont & { organizationId: string }): Promise<CompanyFont | { status: FontProblem }> {
  if (files.length > MOST_FONT_FILES) {
    return { status: "tooMany" };
  }

  if (files.some(({ bytes }) => bytes.byteLength > MOST_FONT_BYTES)) {
    return { status: "tooBig" };
  }

  const opened = files.map((file) => openFile(file)).filter((file) => file !== null);
  const [regular] = opened.toSorted((one, other) => fromRegular(one) - fromRegular(other));

  if (!regular || opened.length < files.length) {
    return { status: "unreadable" };
  }

  const digests = opened.map(({ digest }) => digest);
  const same = await findSameFont({ digests, organizationId });

  if (same) {
    return toCompanyFont(same);
  }

  const kept = await Promise.all(opened.map((file) => keepFile({ file, organizationId })));

  const added = await db
    .insert(tables.brandFonts)
    .values({
      files: kept,
      metrics: regular.read.metrics,
      name: (name?.trim() || regular.read.family.trim()).slice(0, LONGEST_NAME),
      organizationId,
    })
    .returning()
    .then(foundRow);

  return toCompanyFont(added);
}
