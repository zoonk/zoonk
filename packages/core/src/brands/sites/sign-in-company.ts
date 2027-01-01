import "server-only";
import { getSafeAppRelativePath } from "../../auth/ott-redirect";
import { findLiveSite, getSite } from "./get-site";
import { siteAddress } from "./host";

/** Said by a site's sign-in link when a guest has a plan there to keep. */
export const SAVE_PLAN_PARAM = "save";

function toUrl(value: string, base?: URL): URL | null {
  return URL.canParse(value, base) ? new URL(value, base) : null;
}

/** A company's own domain signs in through zoonk.com, whose next page names the company's address. */
function findSiteHost(redirectTo: URL): { host: string; saves: boolean } {
  const next = toUrl(redirectTo.searchParams.get("next") ?? "", redirectTo);
  const saves = [redirectTo, next].some((url) => url?.searchParams.has(SAVE_PLAN_PARAM));

  return siteAddress(redirectTo.host)
    ? { host: redirectTo.host, saves }
    : { host: next?.searchParams.get("host") ?? "", saves };
}

/**
 * The company a person signs in for, from where sign-in sends them back, so the page they're on names
 * the one they came from. Only a claimed company's; anything else is Zoonk's own sign-in.
 */
export async function getSignInCompany(redirectTo: string | null) {
  const target = redirectTo ? toUrl(redirectTo) : null;

  if (!target) {
    return null;
  }

  const { host, saves } = findSiteHost(target);
  const site = host ? await getSite(host) : null;

  return site?.claimed
    ? {
        color: site.color,
        domain: site.website,
        logo: site.logo,
        name: site.name,
        savesPlan: saves,
        subscribed: site.subscribed,
      }
    : null;
}

/**
 * Where a login that began on a company's own domain starts over. That domain keeps its own proof of
 * the login, as short-lived as ours, so starting only ours over would send a code that can't finish.
 */
export async function findOwnDomainLoginUrl(redirectTo: string): Promise<string | null> {
  const target = toUrl(redirectTo);
  const next = target && toUrl(target.searchParams.get("next") ?? "", target);

  if (next?.pathname !== "/api/site-login" || !next.searchParams.has("state")) {
    return null;
  }

  const site = await findLiveSite(next.searchParams.get("host") ?? "");

  if (!site?.custom) {
    return null;
  }

  const login = new URL("/login", `https://${site.hostname}`);
  const page = getSafeAppRelativePath(next.searchParams.get("next"));

  if (page) {
    login.searchParams.set("next", page);
  }

  return login.toString();
}
