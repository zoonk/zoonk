import { Link } from "@/i18n/navigation";
import { useAppLocale } from "@/i18n/use-app-locale";
import { SiteFoot } from "@zoonk/ui/components/site-foot";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { SiteLanguages } from "./site-languages";

export function SiteFooter() {
  const t = useExtracted();
  const locale = useAppLocale();
  const zoonk = locale === DEFAULT_LOCALE ? SITE_URL : `${SITE_URL}/${locale}`;

  return (
    <SiteFoot label={t("Footer")}>
      <Link href="/docs">
        {t({
          description:
            "In the site's menu and footer: leads to the guide on running a company's page from its own AI.",
          message: "Docs",
        })}
      </Link>
      <a href={`${zoonk}/privacy`}>
        {t({
          description: "[policy-link] A public footer link to Zoonk’s privacy policy.",
          message: "Privacy",
        })}
      </a>
      <Link href="/terms">{t("Terms")}</Link>
      <SiteLanguages
        label={t({
          description: "[language-label] Label for choosing the app language.",
          message: "Language",
        })}
      />
    </SiteFoot>
  );
}
