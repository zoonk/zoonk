import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteFoot } from "@zoonk/ui/components/site-foot";
import { getExtracted } from "next-intl/server";
import { SiteLanguages } from "./site-languages";
import { getZoonkUrl } from "./site-links";

/** `isInOneLanguage` for a page that exists only in its own, such as a curriculum code's. */
export async function SiteFooter({ isInOneLanguage = false }: { isInOneLanguage?: boolean }) {
  const [t, privacy, terms] = await Promise.all([
    getExtracted(),
    getZoonkUrl("/privacy"),
    getZoonkUrl("/terms"),
  ]);

  return (
    <SiteFoot label={t("Footer")}>
      <Link href="/contact">{t("Write to us")}</Link>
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
    </SiteFoot>
  );
}
