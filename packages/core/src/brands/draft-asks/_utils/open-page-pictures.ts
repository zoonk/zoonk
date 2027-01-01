import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { optimizeImage } from "../../../images/optimize-image";
import { fetchDocument } from "../../../library/sources/fetch-document";
import { matchesSourceImageSignature } from "../../../library/sources/source-image-signature";
import { IMAGE_CONTENT_TYPES } from "../../../library/sources/source-limits";
import { ATTACHMENT_LIMITS } from "../../attachments/contract";
import { listPictures, replacePictures } from "../../material/page-pictures";

const PICTURE_DEADLINE_MS = 20_000;
const MAX_PICTURE_BYTES = 8_388_608;
const MAX_PICTURE_PIXELS = 40_000_000;
const PICTURES_AT_ONCE = 6;

const isSecure = (target: URL) => target.protocol === "https:";

/**
 * A file by what it really is, not by what its address says: a drawing sent as a picture can take a
 * server minutes. A page can offer AVIF, which a person can't upload, so that one is turned into PNG.
 */
async function openPicture(url: string): Promise<Uint8Array | null> {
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

type Keep = (picture: Uint8Array) => Promise<string | null>;

/** A few at a time, so we never crowd a company's site or hold every picture at once. */
async function keepPictures(urls: readonly string[], keep: Keep): Promise<Map<string, string>> {
  const kept = new Map<string, string>();

  for (let start = 0; start < urls.length; start += PICTURES_AT_ONCE) {
    // oxlint-disable-next-line no-await-in-loop -- The next few wait for these.
    const added = await Promise.all(
      urls.slice(start, start + PICTURES_AT_ONCE).map(async (url) => {
        const opened = await openPicture(url);
        return [url, opened && (await keep(opened))] as const;
      }),
    );

    for (const [url, id] of added) {
      if (id) {
        kept.set(url, id);
      }
    }
  }

  return kept;
}

/** A page's own Markdown often says where its pictures are from where it sits itself. */
function toPictureUrl(address: string, page: string | null): string | null {
  const url = URL.canParse(address, page ?? undefined) ? new URL(address, page ?? undefined) : null;
  return url?.protocol === "https:" || url?.protocol === "http:" ? url.toString() : null;
}

/**
 * Pages with `[picture 1]` where their first picture sits, and what `keep` made of each. One that
 * doesn't open, or that `keep` answers null for, leaves the words its page has for it.
 */
export async function openPagePictures<Page extends { text: string; url: string | null }>({
  keep,
  most,
  pages,
}: {
  keep: Keep;
  most: number;
  pages: readonly Page[];
}): Promise<{ pages: Page[]; pictureIds: string[] }> {
  const urls = pages.flatMap(({ text, url }) =>
    listPictures(text).flatMap(({ address }) => toPictureUrl(address, url) ?? []),
  );

  const kept = await keepPictures([...new Set(urls)].slice(0, most), keep);
  const numbers = new Map([...kept.keys()].map((url, index) => [url, index + 1]));

  const toNumbered = ({ text, url: page }: Page) =>
    replacePictures(text, ({ address, alt }) => {
      const number = numbers.get(toPictureUrl(address, page) ?? "");
      return number ? `[picture ${number}] ${alt}`.trim() : alt;
    });

  return {
    pages: pages.map((page) => ({ ...page, text: toNumbered(page) })),
    pictureIds: [...kept.values()],
  };
}
