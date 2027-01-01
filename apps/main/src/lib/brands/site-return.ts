import { getSafeAppRelativePath } from "@zoonk/core/auth/ott-redirect";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { isLocalhostSupported } from "@zoonk/utils/environment";
import { type SupportedLocale } from "@zoonk/utils/locale";

/** The company site someone came from. Only an address of our own stands in for its public one. */
export function getSiteOrigin({ hostname, origin }: { hostname: string; origin: string | null }) {
  if (origin && URL.canParse(origin)) {
    const url = new URL(origin);

    if (
      url.hostname === hostname &&
      isLocalhostSupported() &&
      hostname.endsWith(".localhost") &&
      ["http:", "https:"].includes(url.protocol)
    ) {
      return url.origin;
    }

    if (
      process.env.VERCEL_ENV === "preview" &&
      url.protocol === "https:" &&
      (url.hostname.endsWith("-zoonk.vercel.app") || url.hostname === "sites.zoonk.dev")
    ) {
      return url.origin;
    }
  }

  return `https://${hostname}`;
}

/** A company's pages that anyone reads. The rest of its site is for whoever studies there. */
const COMPANY_PAGE = /^(?:\/[a-z]{2})?\/(?:courses|jobs|lessons|products|topics)(?:[/?]|$)/u;

/** Where someone who doesn't accept what a company sees goes back to: the page that asked them. */
export function getCancelHref({
  hostname,
  locale,
  params,
}: {
  hostname: string;
  locale: SupportedLocale;
  params: URLSearchParams;
}): string {
  const next = getSafeAppRelativePath(params.get("next"));

  if (params.get("main") === "1") {
    return getPathname({ href: next ?? "/", locale });
  }

  const origin = getSiteOrigin({ hostname, origin: params.get("origin") });
  return new URL(next && COMPANY_PAGE.test(next) ? next : "/", origin).href;
}
