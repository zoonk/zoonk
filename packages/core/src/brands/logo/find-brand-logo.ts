import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { type PageIcons, readPageIcons } from "../../library/products/page-tags";
import { decodePage } from "../../library/sources/decode-page";
import { fetchDocument } from "../../library/sources/fetch-document";
import { type Logo, drawLogo } from "./draw-logo";
import { readManifestIcons, readStatedLogos, toLogoAddresses } from "./logo-addresses";

const DEADLINE_MS = 10_000;
/** A few shops send their whole catalog with their home page. */
const PAGE_BYTES = 10_000_000;
const PICTURE_BYTES = 5_000_000;

/** More than any real site declares, so a page listing thousands can't keep us fetching. */
const MOST_ADDRESSES = 24;

/** A phone draws a page's marks with this many pixels. */
const SHARP_EDGE = 96;
/** Less than this blurs too much to be better than the company's initials. */
const SMALLEST_EDGE = 40;
/** A longer wordmark that wasn't made to be an icon can't be read inside a small square. */
const LONGEST_STRETCH = 2.5;

type Declared = Pick<PageIcons, "icons" | "themeColor"> & {
  /** Logos that weren't made to be icons. */
  logos: string[];
};

async function readText(url: string) {
  // oxlint-disable-next-line zoonk/no-silent-catch -- A site that refuses our reader still has its usual addresses and an index's copy.
  const { data } = await safeAsync(() =>
    fetchDocument(url, { deadlineMs: DEADLINE_MS, maxBytes: PAGE_BYTES }),
  );

  return (
    data && {
      text: decodePage({
        bytes: data.bytes,
        charset: data.charset,
        isHtml: data.contentType.includes("html"),
      }),
      url: data.url,
    }
  );
}

async function readDeclared(site: string): Promise<Declared> {
  const home = await readText(site);

  if (!home) {
    return { icons: [], logos: [], themeColor: null };
  }

  const page = { html: home.text, url: home.url };
  const { homeLinkImage, icons, manifestUrl, themeColor } = readPageIcons(page);
  const manifest = manifestUrl ? await readText(manifestUrl) : null;

  const inManifest = manifest ? readManifestIcons({ json: manifest.text, url: manifest.url }) : [];

  return {
    icons: [...icons, ...inManifest],
    logos: [...readStatedLogos(page), ...(homeLinkImage ? [homeLinkImage] : [])],
    themeColor,
  };
}

async function readLogo(url: string): Promise<Logo | null> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- An address with no picture is left for the next one.
  const { data } = await safeAsync(async () => {
    const { bytes } = await fetchDocument(url, {
      deadlineMs: DEADLINE_MS,
      maxBytes: PICTURE_BYTES,
    });

    return drawLogo(bytes);
  });

  return data && data.edge >= SMALLEST_EDGE ? data : null;
}

async function readLogos(addresses: string[]): Promise<Logo[]> {
  const read = await Promise.all(
    addresses.slice(0, MOST_ADDRESSES).map((address) => readLogo(address)),
  );

  return read.filter((logo) => logo !== null);
}

/** Google's copy of a site's icon, for a site that lets search engines in and not our reader. */
function toIndexedIcon(site: string): string {
  return `https://www.google.com/s2/favicons?sz=256&domain=${new URL(site).hostname}`;
}

/**
 * The logo a company's site shows for itself, ready to store, and the color the site declares. Its
 * own icons come first, since they're made to be read in a small square.
 */
export async function findBrandLogo(
  site: string,
): Promise<{ logo: Logo | null; themeColor: string | null }> {
  const { icons, logos, themeColor } = await readDeclared(site);
  const usual = ["/apple-touch-icon.png", "/favicon.ico"].map((path) => new URL(path, site).href);

  const [asIcons, asLogos, indexed] = await Promise.all([
    readLogos(toLogoAddresses([...icons, ...usual])),
    readLogos(toLogoAddresses(logos)),
    readLogos([toIndexedIcon(site)]),
  ]);

  const found = [
    ...asIcons,
    ...asLogos.filter(({ stretch }) => stretch <= LONGEST_STRETCH),
    ...indexed,
  ];

  const logo = found.find(({ edge }) => edge >= SHARP_EDGE) ?? found[0] ?? null;

  return { logo, themeColor };
}
