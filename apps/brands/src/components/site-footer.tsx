import { Link } from "@/i18n/navigation";
import { useAppLocale } from "@/i18n/use-app-locale";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { SiteLanguages } from "./site-languages";

/** Read once when the server starts, so rendering never depends on the clock. */
const COPYRIGHT_YEAR = String(new Date().getFullYear());

export function SiteFooter() {
  const t = useExtracted();
  const locale = useAppLocale();
  const zoonk = locale === DEFAULT_LOCALE ? SITE_URL : `${SITE_URL}/${locale}`;

  return (
    <div className="st-band">
      <footer className="st-wrap brands-foot">
        <div className="st-legal">
          <p>{t("© {year} Zoonk", { year: COPYRIGHT_YEAR })}</p>
          <nav aria-label={t("Footer")}>
            <Link href="/docs">
              {t({
                description:
                  "A footer link to the guide on running a company's page from its own AI.",
                message: "Docs",
              })}
            </Link>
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
            />
          </nav>
        </div>
      </footer>
    </div>
  );
}
