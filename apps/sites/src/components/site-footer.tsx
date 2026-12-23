import { getSiteLanguages } from "@/lib/site";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { getMainPageUrl } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { SiteLanguage } from "./site-language";

const LINK_CLASS = buttonVariants({ size: "sm", variant: "ghost" });

/** Whose software this is and its terms, quietly, and the languages the company offers. */
export async function SiteFooter({ site }: { site: LiveSite }) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const languages = getSiteLanguages(site);

  return (
    <footer className="text-muted-foreground flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-(--page-gutter) pt-10 pb-6 text-sm">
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
        <span className="basis-full text-center text-balance">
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
      <span className="text-compact px-2.5 font-medium">
        {t({
          description: "At the foot of a company's page: the page is only for adults.",
          message: "Adults only",
        })}
      </span>
      {languages.length > 1 && <SiteLanguage languages={languages} />}
    </footer>
  );
}
