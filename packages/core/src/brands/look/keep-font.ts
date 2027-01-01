import "server-only";
import { put } from "@vercel/blob";
import { type BrandFont, type TransactionClient, db, foundRow, tables } from "@zoonk/db";
import { getPrivateBlobStore } from "@zoonk/utils/private-blob-store";
import { digestFile } from "../attachments/_utils/digest-file";
import { withTeamLocked } from "../team/lock-team";
import { toCompanyFont } from "./company-fonts";
import { type CompanyFont } from "./draw-look";
import { MOST_FONT_BYTES, MOST_FONT_FILES } from "./font-limits";
import { FONT_TYPES, type FontFile, fontFilesSchema } from "./look-contract";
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
  name: string;
};

/** `file` is its place among those sent. */
type FontFileProblem = { file: number; problem: "tooBig" | "unreadable" };

export type FontRefusal =
  | { problems: FontFileProblem[]; status: "refused" }
  | { status: "tooMany" };

type OpenedFile = SentFont["files"][number] & { digest: string; read: ReadFont };

function openFile(
  sent: SentFont["files"][number],
  file: number,
): FontFileProblem | (OpenedFile & { problem?: undefined }) {
  if (sent.bytes.byteLength > MOST_FONT_BYTES) {
    return { file, problem: "tooBig" };
  }

  const read = readFontFile(sent.bytes);

  return read
    ? { ...sent, digest: digestFile(Buffer.from(sent.bytes)), read }
    : { file, problem: "unreadable" };
}

/** Whoever picks a whole typeface sends its italics too, and a page writes nothing with them. */
function withoutItalics(files: readonly OpenedFile[]): readonly OpenedFile[] {
  const upright = files.filter(({ read }) => !read.isSlanted);
  return upright.length > 0 ? upright : files;
}

const fromRegular = ({ read, weights = read.weights }: OpenedFile) =>
  Math.max(weights.from - REGULAR, REGULAR - weights.to, 0);

/** The same files sent again are the typeface that's already there. */
async function findSameFont(
  { digests, organizationId }: { digests: readonly string[]; organizationId: string },
  client: TransactionClient = db,
): Promise<BrandFont | undefined> {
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

/**
 * Keeps a typeface as it came, for the company's own pages alone. All of its files or none, so a
 * page never lacks a weight its team thinks it has.
 */
export async function keepFont({
  files,
  name,
  organizationId,
}: SentFont & { organizationId: string }): Promise<CompanyFont | FontRefusal> {
  if (files.length > MOST_FONT_FILES) {
    return { status: "tooMany" };
  }

  const read = files.map((file, index) => openFile(file, index));
  const problems = read.filter((file) => file.problem !== undefined);
  const opened = withoutItalics(read.filter((file) => file.problem === undefined));
  const [regular] = opened.toSorted((one, other) => fromRegular(one) - fromRegular(other));

  if (!regular || problems.length > 0) {
    return { problems, status: "refused" };
  }

  const digests = opened.map(({ digest }) => digest);
  const same = await findSameFont({ digests, organizationId });

  if (same) {
    return toCompanyFont(same);
  }

  const kept = await Promise.all(opened.map((file) => keepFile({ file, organizationId })));

  const added = await withTeamLocked(
    organizationId,
    async (tx) =>
      (await findSameFont({ digests, organizationId }, tx)) ??
      tx
        .insert(tables.brandFonts)
        .values({
          files: fontFilesSchema.parse(kept),
          metrics: regular.read.metrics,
          name: name.trim().slice(0, LONGEST_NAME),
          organizationId,
        })
        .returning()
        .then(foundRow),
  );

  return toCompanyFont(added);
}
