import "server-only";
import { type LiveSite, getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { MARKDOWN_TYPE } from "@zoonk/page-markdown/site";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { keepAtEdge } from "./keep-at-edge";
import { getMainLanguage, getSiteLanguages } from "./site";

const DAY_IN_SECONDS = 86_400;

/**
 * A page of a company as text, for AI agents. Only one that search engines may find has it: one
 * that isn't live, or that nobody has claimed, answers like an address no company has.
 */
export async function answerText(
  asked: string,
  write: (page: {
    language: SupportedLocale;
    site: LiveSite;
    toUrl: (href: string) => string;
  }) => Promise<string | null>,
): Promise<Response> {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return new Response(null, { status: 404 });
  }

  const language = getSiteLanguages(site).find((one) => one === asked) ?? getMainLanguage(site);

  const text = await write({
    language,
    site,
    toUrl: (href) => `https://${site.canonicalHost}${getPathname({ href, locale: language })}`,
  });

  return text === null
    ? new Response(null, { status: 404 })
    : new Response(text, {
        headers: {
          ...keepAtEdge({ organizationId: site.organizationId, seconds: DAY_IN_SECONDS }),
          "Cache-Control": "public, max-age=0, must-revalidate",
          "Content-Type": `${MARKDOWN_TYPE}; charset=utf-8`,
          // The same address answers a browser with the page.
          Vary: "Accept",
        },
      });
}
