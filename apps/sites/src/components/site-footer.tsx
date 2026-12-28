import { getSiteLanguages } from "@/lib/site";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { CompanyPageFoot } from "@zoonk/ui/patterns/company-page/company-page";
import { getMainPageUrl } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { SiteLanguage } from "./site-language";

const LINK_CLASS =
  "hover:text-foreground focus-visible:ring-ring/50 hit-area relative rounded-sm transition-colors outline-none focus-visible:ring-[3px]";

/** Whose software this is and its terms, quietly, and the languages the company offers. */
export async function SiteFooter({ site }: { site: LiveSite }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const languages = getSiteLanguages(site);

  return (
    <CompanyPageFoot>
      {site.claimed ? (
        <a
          aria-label={t({
            description: "The Zoonk logo at the foot of a company's page: Zoonk runs it.",
            message: "Made with Zoonk",
          })}
          className={LINK_CLASS}
          href={getMainPageUrl({ locale, path: "/" })}
        >
          <ZoonkLogo className="size-4" />
        </a>
      ) : (
        <span className="basis-full">
          {t({
            description:
              "At the foot of a page we made for a company that hasn't claimed it. {company} is its name.",
            message: "Made by Zoonk, not by {company}.",
            values: { company: site.name },
          })}{" "}
          <a
            className="text-foreground soft-link font-medium"
            href={`mailto:hello@zoonk.com?subject=${encodeURIComponent(`Remove ${site.canonicalHost}`)}`}
          >
            {t("Remove this page")}
          </a>
        </span>
      )}
      <a className={LINK_CLASS} href={getMainPageUrl({ locale, path: "/privacy" })}>
        {t({
          description: "[policy-link] A public footer link to Zoonk’s privacy policy.",
          message: "Privacy",
        })}
      </a>
      <a className={LINK_CLASS} href={getMainPageUrl({ locale, path: "/terms" })}>
        {t("Terms")}
      </a>
      {languages.length > 1 && <SiteLanguage languages={languages} />}
    </CompanyPageFoot>
  );
}
