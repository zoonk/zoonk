import { getExtracted } from "next-intl/server";
import { SiteLanguages } from "./site-languages";
import { getZoonkUrl } from "./site-links";

/** Read once when the server starts, so rendering never depends on the clock. */
const COPYRIGHT_YEAR = String(new Date().getFullYear());

/** `isInOneLanguage` for a page that exists only in its own, such as a curriculum code's. */
export async function SiteFooter({ isInOneLanguage = false }: { isInOneLanguage?: boolean }) {
  const [t, privacy, support, terms] = await Promise.all([
    getExtracted(),
    getZoonkUrl("/privacy"),
    getZoonkUrl("/support"),
    getZoonkUrl("/terms"),
  ]);

  return (
    <div className="st-band">
      <footer className="st-wrap st-foot-line">
        <div className="st-legal">
          <p>{t("© {year} Zoonk", { year: COPYRIGHT_YEAR })}</p>
          <nav aria-label={t("Footer")}>
            <a href={support}>{t("Write to us")}</a>
            <a href={privacy}>
              {t({
                description: "[policy-link] A public footer link to Zoonk’s privacy policy.",
                message: "Privacy",
              })}
            </a>
            <a href={terms}>{t("Terms")}</a>
            {!isInOneLanguage && (
              <SiteLanguages
                label={t({
                  description: "[language-label] Label for choosing the app language.",
                  message: "Language",
                })}
              />
            )}
          </nav>
        </div>
      </footer>
    </div>
  );
}
