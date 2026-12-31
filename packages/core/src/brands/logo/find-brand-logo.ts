import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { type PageIcons, readPageIcons } from "../../library/products/page-tags";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { decodePage } from "../../library/sources/decode-page";
import {
  PermanentDocumentError,
  fetchDocument,
  readFailedStatus,
} from "../../library/sources/fetch-document";
import { type Logo, drawLogo } from "./draw-logo";
import { readManifestIcons, readStatedLogos, toLogoAddresses } from "./logo-addresses";

const DEADLINE_MS = 10_000;
/** A few shops send their whole catalog with their home page. */
const PAGE_BYTES = 10_000_000;
const PICTURE_BYTES = 5_000_000;

/** Far past any real icon, and a site can send several at once. */
const PICTURE_PIXELS = 16_777_216;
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
  const {
    bytes,
    charset,
    contentType,
    url: address,
  } = await fetchDocument(url, {
    allowRedirect: (target) => toRegistrableDomain(target.href) === toRegistrableDomain(url),
    deadlineMs: DEADLINE_MS,
    maxBytes: PAGE_BYTES,
  });

  return {
    text: decodePage({ bytes, charset, isHtml: contentType.includes("html") }),
    url: address,
  };
}

async function readManifest(url: string): Promise<string[]> {
  // oxlint-disable-next-line zoonk/no-silent-catch -- The page's own icons are enough without it.
  const { data } = await safeAsync(() => readText(url));
  return data ? readManifestIcons({ json: data.text, url: data.url }) : [];
}

/** Null for a site that moved to another domain, whose icons may be another company's. */
async function readDeclared(site: string): Promise<Declared | null> {
  const { data: home, error } = await safeAsync(() => readText(site));

  if (error instanceof PermanentDocumentError && readFailedStatus(error) === null) {
    return null;
  }

  // One that refuses our reader still has its usual addresses and an index's copy.
  if (error) {
    return { icons: [], logos: [], themeColor: null };
  }

  const page = { html: home.text, url: home.url };
  const { homeLinkImage, icons, manifestUrl, themeColor } = readPageIcons(page);
  const inManifest = manifestUrl ? await readManifest(manifestUrl) : [];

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

    return drawLogo(bytes, { maxPixels: PICTURE_PIXELS });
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

function pickSharp(logos: Logo[]): Logo | null {
  return logos.find(({ edge }) => edge >= SHARP_EDGE) ?? null;
}

/**
 * The logo a company's site shows for itself, ready to store, and the color the site declares. Its
 * own icons come first, since they're made to be read in a small square, and a small one only when
 * nothing sharper turns up.
 */
export async function findBrandLogo(
  site: string,
): Promise<{ logo: Logo | null; themeColor: string | null }> {
  const declared = await readDeclared(site);

  if (!declared) {
    return { logo: null, themeColor: null };
  }

  const { icons, logos, themeColor } = declared;
  const usual = ["/apple-touch-icon.png", "/favicon.ico"].map((path) => new URL(path, site).href);
  const asIcons = await readLogos(toLogoAddresses([...icons, ...usual]));
  const icon = pickSharp(asIcons);

  if (icon) {
    return { logo: icon, themeColor };
  }

  const read = await readLogos([...toLogoAddresses(logos), toIndexedIcon(site)]);
  const others = read.filter(({ stretch }) => stretch <= LONGEST_STRETCH);
  return { logo: pickSharp(others) ?? asIcons[0] ?? others[0] ?? null, themeColor };
}
