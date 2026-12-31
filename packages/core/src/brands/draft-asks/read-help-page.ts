import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { optimizeImage } from "../../images/optimize-image";
import { decodePage } from "../../library/sources/decode-page";
import {
  PermanentDocumentError,
  fetchDocument,
  toSourceUrl,
} from "../../library/sources/fetch-document";
import { matchesSourceImageSignature } from "../../library/sources/source-image-signature";
import { IMAGE_CONTENT_TYPES } from "../../library/sources/source-limits";
import { ATTACHMENT_LIMITS } from "../attachments/contract";
import { type PagePicture, readPageWithPictures } from "./_utils/page-with-pictures";

const PAGE_DEADLINE_MS = 30_000;
const PICTURE_DEADLINE_MS = 20_000;
const MAX_PAGE_BYTES = 5_242_880;
const MAX_PICTURE_BYTES = 8_388_608;
const MAX_PICTURE_PIXELS = 40_000_000;
const PICTURES_AT_ONCE = 6;

const IS_WEB = /^https?:\/\//iu;

/** The page someone typed, over https alone. Null when it isn't an address anyone can open. */
export function toHelpPageUrl(typed: string): string | null {
  const address = typed.trim();

  return toSourceUrl(
    IS_WEB.test(address) ? address.replace(/^http:/iu, "https:") : `https://${address}`,
  );
}

const isSecure = (target: URL) => target.protocol === "https:";

/**
 * A file by what it really is, not by what its address says: a drawing sent as a picture can take a
 * server minutes. A page can offer AVIF, which a person can't upload, so that one is turned into PNG.
 */
async function openFile(url: string): Promise<Uint8Array | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A picture that doesn't open is left out, as if its page didn't have it.
  const { data: file } = await safeAsync(() =>
    fetchDocument(url, {
      allowRedirect: isSecure,
      deadlineMs: PICTURE_DEADLINE_MS,
      maxBytes: MAX_PICTURE_BYTES,
    }),
  );

  const isKind = (contentType: string) =>
    file !== null && matchesSourceImageSignature({ bytes: file.bytes, contentType });

  if (!file || IMAGE_CONTENT_TYPES.some((contentType) => isKind(contentType))) {
    return file?.bytes ?? null;
  }

  const opened =
    isKind("image/avif") &&
    (await optimizeImage({
      format: "png",
      image: file.bytes,
      limitInputPixels: MAX_PICTURE_PIXELS,
      maxEdge: ATTACHMENT_LIMITS.edge,
    }));

  return opened ? opened.data : null;
}

/** The larger file when there's one, or the picture as the page shows it. */
async function openPicture({ opens, url }: PagePicture): Promise<Uint8Array | null> {
  return (opens && (await openFile(opens))) || openFile(url);
}

type Keep<Kept> = (picture: Uint8Array) => Promise<Kept | null>;

/** A few at a time, so we never crowd a company's site or hold every picture at once. */
async function keepPictures<Kept>(
  pictures: readonly PagePicture[],
  keep: Keep<Kept>,
): Promise<(Kept | null)[]> {
  const kept: (Kept | null)[] = [];

  for (let start = 0; start < pictures.length; start += PICTURES_AT_ONCE) {
    const batch = pictures.slice(start, start + PICTURES_AT_ONCE);

    // oxlint-disable-next-line no-await-in-loop -- The next few wait for these.
    const added = await Promise.all(
      batch.map(async (picture) => {
        const opened = await openPicture(picture);
        return opened && keep(opened);
      }),
    );

    kept.push(...added);
  }

  return kept;
}

/** Leaves out the pictures nobody kept, and numbers the others from 1. */
function renumber({ kept, text }: { kept: readonly unknown[]; text: string }): string {
  const numbers = new Map<number, number>();

  for (const [index, picture] of kept.entries()) {
    if (picture !== null) {
      numbers.set(index + 1, numbers.size + 1);
    }
  }

  return text
    .replaceAll(/\[picture (?<number>\d+)\]\n?/gu, (_mark, number: string) => {
      const now = numbers.get(Number(number));
      return now ? `[picture ${now}]\n` : "";
    })
    .trim();
}

export type HelpPage<Kept> = { pictures: Kept[]; text: string };

/**
 * A help page as anyone sees it, without an account: its words, and what `keep` made of each of its
 * pictures. Null when nothing of it opens; a site that only failed to answer throws, for a retry.
 */
export async function readHelpPage<Kept>({
  keep,
  url,
}: {
  /** Null leaves a picture out, such as one too small to show. */
  keep: Keep<Kept>;
  url: string;
}): Promise<HelpPage<Kept> | null> {
  const { data: page, error } = await safeAsync(() =>
    fetchDocument(url, {
      allowRedirect: isSecure,
      deadlineMs: PAGE_DEADLINE_MS,
      maxBytes: MAX_PAGE_BYTES,
    }),
  );

  if (error instanceof PermanentDocumentError || (page && page.contentType !== "text/html")) {
    return null;
  }

  if (error) {
    throw error;
  }

  const { bytes, charset, url: address } = page;
  const html = decodePage({ bytes, charset, isHtml: true });
  const { pictures, text } = readPageWithPictures({ html, url: address });
  const kept = await keepPictures(pictures, keep);

  return { pictures: kept.filter((picture) => picture !== null), text: renumber({ kept, text }) };
}
