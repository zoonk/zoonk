import { getString, isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { readStructuredData } from "../../library/products/page-tags";
import { toRegistrableDomain } from "../../library/products/registrable-domain";

/** What a site builder gives a site whose owner chose no icon: the builder's logo, not theirs. */
const BUILDERS_OWN =
  /parastorage\.com\/client\/pfavico|assets\.squarespace\.com\/universal\/default-|\/wp-includes\/images\/w-logo|website-files\.com\/img\/(?:favicon|webclip)|framerusercontent\.com\/sites\/icons\/default-|\/vite\.svg/iu;

const SIZE_FIELDS = ["crop", "h", "height", "w", "width"];
/** The size builders add to a copy's file name: `icon-32x32.png`, `icon_100x.svg`. */
const SIZE_IN_NAME = /[-_]\d+x\d*(?=\.[a-z]+$)/iu;

const SQUARESPACE_SMALL = /^\d+w$/u;
const SQUARESPACE_LARGE = "500w";

/**
 * The same picture at its own size, then as written: image services shrink a site's icon to a tab's
 * 32 pixels by its address.
 */
function withOriginal(address: string): string[] {
  const url = new URL(address);

  for (const field of SIZE_FIELDS) {
    url.searchParams.delete(field);
  }

  if (SQUARESPACE_SMALL.test(url.searchParams.get("format") ?? "")) {
    url.searchParams.set("format", SQUARESPACE_LARGE);
  }

  const resized = url.toString();
  url.pathname = url.pathname.replace(SIZE_IN_NAME, "");
  return [url.toString(), resized, address];
}

/** Every address to try for each picture, without the ones a site's builder put there. */
export function toLogoAddresses(pictures: readonly string[]): string[] {
  const own = pictures.filter((address) => !BUILDERS_OWN.test(address));
  return [...new Set(own.flatMap((address) => withOriginal(address)))];
}

function toAddress({ base, value }: { base: string; value: unknown }): string[] {
  const address = isJsonObject(value)
    ? (getString(value, "contentUrl") ?? getString(value, "url"))
    : value;

  return typeof address === "string" && URL.canParse(address.trim(), base)
    ? [new URL(address.trim(), base).toString()]
    : [];
}

/** A page can describe the group a company belongs to, whose logo isn't the company's. */
function isAboutAnother({ base, owner }: { base: string; owner: object }): boolean {
  const about = getString(owner, "url") ?? getString(owner, "@id");
  const domain = about && URL.canParse(about) ? toRegistrableDomain(about) : null;
  return domain !== null && domain !== toRegistrableDomain(base);
}

/** The page's own company or its publisher, never what it sells: a shop's product states its maker's logo. */
function listLogos({ base, value }: { base: string; value: unknown }): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry) => listLogos({ base, value: entry }));
  }

  if (!isJsonObject(value) || isAboutAnother({ base, owner: value })) {
    return [];
  }

  return [
    ...toAddress({ base, value: value.logo }),
    ...listLogos({ base, value: value["@graph"] }),
    ...listLogos({ base, value: value.publisher }),
  ];
}

/** The logos a page's structured data gives the company it's about. */
export function readStatedLogos({ html, url }: { html: string; url: string }): string[] {
  return readStructuredData(html).flatMap((json) =>
    listLogos({ base: url, value: parseJsonOrNull(json) }),
  );
}

/** Made for a system to recolor or to cut to its own shape. */
const FOR_A_SYSTEM = /maskable|monochrome/u;

function readWidth(icon: unknown): number {
  return Number(/^\d+/u.exec(getString(icon, "sizes") ?? "")?.[0] ?? 0);
}

/** A web app manifest's icons, the largest first. */
export function readManifestIcons({ json, url }: { json: string; url: string }): string[] {
  const manifest = parseJsonOrNull(json);
  const icons = isJsonObject(manifest) && Array.isArray(manifest.icons) ? manifest.icons : [];

  return icons
    .filter((icon) => !FOR_A_SYSTEM.test(getString(icon, "purpose") ?? ""))
    .toSorted((first, second) => readWidth(second) - readWidth(first))
    .flatMap((icon) => toAddress({ base: url, value: getString(icon, "src") }));
}
