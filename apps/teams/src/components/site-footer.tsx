import { type LawPath } from "@/lib/laws";
import { type SitePath } from "@/lib/site-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { SiteLanguages } from "./site-languages";
import { TalkToUs } from "./talk-to-us";

/** Read once when the server starts, so rendering never depends on the clock. */
const COPYRIGHT_YEAR = String(new Date().getFullYear());

export function SiteFooter({
  locales,
  path,
}: {
  locales?: readonly SupportedLocale[];
  path: LawPath | SitePath;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const zoonk = locale === DEFAULT_LOCALE ? SITE_URL : `${SITE_URL}/${locale}`;

  return (
    <div className="st-band">
      <footer className="st-wrap st-foot-line">
        <div className="st-legal">
          <p>{t("© {year} Zoonk", { year: COPYRIGHT_YEAR })}</p>
          <nav aria-label={t("Footer")}>
            <Link href="/privacy">
              {t({
                description:
                  "In the footer: leads to the page that says what a company sees about each person, and what only the person sees.",
                message: "Who sees what",
              })}
            </Link>
            <TalkToUs />
            <a href={`${zoonk}/privacy`}>
              {t({
                description: "[policy-link] A public footer link to Zoonk’s privacy policy.",
                message: "Privacy",
              })}
            </a>
            <a href={`${zoonk}/terms`}>{t("Terms")}</a>
            <SiteLanguages
              label={t({
                description: "[language-label] Label for choosing the app language.",
                message: "Language",
              })}
              locales={locales}
              path={path}
            />
          </nav>
        </div>
      </footer>
    </div>
  );
}
