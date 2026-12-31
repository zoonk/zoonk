import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { fetchDocument } from "../../library/sources/fetch-document";
import { type FontFace, toTypefaceName } from "./font-faces";
import { MOST_FONT_BYTES, MOST_FONT_FILES } from "./font-limits";
import { type SentFont, keepFont } from "./keep-font";
import { type CompanyLook, ROUNDEST_CORNER, TITLE_TRACKING, TITLE_WEIGHTS } from "./look-contract";
import { type WebsiteLook } from "./read-website-look";

const FONT_DEADLINE_MS = 8000;

/** A button is about this tall, wherever its site draws it. */
const BUTTON_HEIGHT = 40;
const USUAL_CORNER = 10;
const NEARLY_ROUND = 0.45;
const EM_SHARE = 1000;

function within(value: number, { max, min }: { max: number; min: number }): number {
  return Math.round(Math.min(max, Math.max(min, value)));
}

function toCorner(share: number | null): CompanyLook["corner"] {
  if (share === null) {
    return USUAL_CORNER;
  }

  return share >= NEARLY_ROUND
    ? "pill"
    : within(share * BUTTON_HEIGHT, { max: ROUNDEST_CORNER, min: 0 });
}

async function fetchFont({ letters, urls, weights }: FontFace): Promise<SentFont["files"]> {
  const [url = ""] = urls;

  // oxlint-disable-next-line zoonk/no-silent-catch -- A typeface that doesn't come leaves the page in a device's own.
  const { data } = await safeAsync(() =>
    fetchDocument(url, {
      allowRedirect: ({ protocol }) => protocol === "https:",
      deadlineMs: FONT_DEADLINE_MS,
      maxBytes: MOST_FONT_BYTES,
    }),
  );

  return data ? [{ bytes: data.bytes, letters, weights }] : [];
}

/** The typeface on the company's own pages. Null when its site keeps it, or it's too large for a phone. */
async function keepTypeface({
  face: { faces, family },
  organizationId,
}: {
  face: WebsiteLook["text"];
  organizationId: string;
}): Promise<string | null> {
  const fetched = await Promise.all(faces.slice(0, MOST_FONT_FILES).map((face) => fetchFont(face)));
  const files = fetched.flat();

  if (!family || files.length === 0) {
    return null;
  }

  const { data, error } = await safeAsync(() =>
    keepFont({ files, name: toTypefaceName(family), organizationId }),
  );

  if (error) {
    logWarning("A company's typeface wasn't kept, so its page shows a device's own", { error });
  }

  return data && "id" in data ? data.id : null;
}

/** What was read off a website, as its company's page can wear it, with the typefaces kept. */
export async function keepWebsiteLook({
  organizationId,
  read: { colors, corner, dark, text, title },
}: {
  organizationId: string;
  read: WebsiteLook;
}): Promise<CompanyLook> {
  // One after the other, so a typeface both use is kept once.
  const textFont = await keepTypeface({ face: text, organizationId });

  const titleFont =
    title.family === text.family && title.faces.every((face) => text.faces.includes(face))
      ? textFont
      : await keepTypeface({ face: title, organizationId });

  return {
    colors,
    corner: toCorner(corner),
    dark,
    text: { fontId: textFont, kind: text.kind },
    title: {
      fontId: titleFont,
      kind: title.kind,
      tracking: within(title.tracking * EM_SHARE, TITLE_TRACKING),
      weight: within(title.weight, TITLE_WEIGHTS),
    },
  };
}
