import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { fetchDocument } from "../../library/sources/fetch-document";
import { readIconColor, readIconEdge } from "./brand-color";

const ICON_DEADLINE_MS = 4000;
/** A browser tab's 16 or 32 pixels blur at the size a page draws its logo. */
const MIN_EDGE = 48;

type BrandIcon = { bytes: Uint8Array; color: string | null; url: string };

async function readIcon(url: string): Promise<BrandIcon | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A page without an icon shows the company's first letter.
  const { data } = await safeAsync(async () => {
    const { bytes } = await fetchDocument(url, {
      deadlineMs: ICON_DEADLINE_MS,
      maxBytes: 1_000_000,
    });

    return (await readIconEdge(bytes)) >= MIN_EDGE
      ? { bytes, color: await readIconColor(bytes), url }
      : null;
  });

  return data;
}

/**
 * The site's icon and its color. A missing one, an `.ico` or a tiny one can't be drawn, so it tries the address
 * most sites keep an icon for phones at.
 */
export async function readBrandIcon({
  iconUrl,
  url,
}: {
  iconUrl: string | null;
  url: string;
}): Promise<BrandIcon | null> {
  const usual = new URL("/apple-touch-icon.png", url).toString();

  const [declared, touch] = await Promise.all([
    iconUrl ? readIcon(iconUrl) : null,
    readIcon(usual),
  ]);

  return declared ?? touch;
}
