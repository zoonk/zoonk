import "server-only";
import { listBrandOpenings } from "@zoonk/core/brands/openings/get-openings";
import { type LiveSite, getRequestSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { listSiteNews, listSiteProducts } from "@zoonk/core/brands/sites/site-content";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { isDashboardPath } from "./dashboard-path";
import { PATH_HEADER } from "./path-header";

/** The languages a company's site is read in, its main one first. */
export function getSiteLanguages(site: Pick<LiveSite, "languages">): SupportedLocale[] {
  const offered = site.languages.filter((language) => isValidLocale(language));
  return offered.length > 0 ? offered : ["en"];
}

/** The company whose site this is; an address no company has isn't found. */
export async function getCompanySite(): Promise<LiveSite> {
  const site = await getRequestSite();
  return site ?? notFound();
}

/**
 * A language the company doesn't offer opens the same page in its main one. The language is always
 * written in that address, since a browser asking for another would be sent back here without it.
 */
export async function keepToSiteLanguages(site: LiveSite): Promise<void> {
  const locale = await getAppLocale();
  const languages = getSiteLanguages(site);
  const [main = "en"] = languages;

  if (languages.includes(locale)) {
    return;
  }

  const request = await headers();
  const path = request.get(PATH_HEADER) ?? "/";

  if (isDashboardPath(path)) {
    return;
  }

  const [, first = "", ...rest] = path.split("/");
  const unprefixed = isValidLocale(first.split("?")[0] ?? "") ? `/${rest.join("/")}` : path;
  redirect({ forcePrefix: true, href: unprefixed, locale: main });
}

/** Nothing yet while a page is being made or when it couldn't be. */
export async function readSitePage(site: LiveSite) {
  const language = await getAppLocale();
  const place = { language, organizationId: site.organizationId };

  const [page, products, news, jobs] = await Promise.all([
    getSitePage(place),
    listSiteProducts(place),
    listSiteNews(place),
    listBrandOpenings(site.slug),
  ]);

  return { jobs: jobs ?? [], news, page, products };
}

/** Only a picture we store: another address would make a visitor, or the share card, ask it. */
function isOwnPicture(url: string): boolean {
  return (
    URL.canParse(url) &&
    new URL(url).protocol === "https:" &&
    PUBLIC_IMAGE_HOSTS.some((host) => host === new URL(url).hostname)
  );
}

/** The company as its site draws it: nobody else's logo shows on a page its owner hasn't claimed. */
export function toCompany(site: LiveSite) {
  const logo = site.claimed && site.logo && isOwnPicture(site.logo) ? site.logo : null;
  return { color: site.color, logo, name: site.name };
}
