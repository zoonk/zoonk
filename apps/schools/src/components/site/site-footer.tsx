import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { getExtracted } from "next-intl/server";
import { SiteLanguages } from "./site-languages";

/** Read once when the server starts, so rendering never depends on the clock. */
const COPYRIGHT_YEAR = String(new Date().getFullYear());

export async function SiteFooter() {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const zoonk = locale === DEFAULT_LOCALE ? SITE_URL : `${SITE_URL}/${locale}`;

  return (
    <div className="st-band">
      <footer className="st-wrap st-foot-line">
        <div className="st-legal">
          <p>{t("© {year} Zoonk", { year: COPYRIGHT_YEAR })}</p>
          <nav aria-label={t("Footer")}>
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
