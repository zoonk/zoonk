import { type LawPath } from "@/lib/laws";
import { type OpenPath } from "@/lib/site-paths";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { SiteFoot } from "@zoonk/ui/components/site-foot";
import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";
import { SITE_URL } from "@zoonk/utils/url";
import { useExtracted } from "next-intl";
import { SiteLanguages } from "./site-languages";
import { TalkToUs } from "./talk-to-us";

// copied-on-purpose: each site's footer has its own links, and words are read from the app that shows them.
export function SiteFooter({
  locales,
  path,
}: {
  locales?: readonly SupportedLocale[];
  path: LawPath | OpenPath;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const zoonk = locale === DEFAULT_LOCALE ? SITE_URL : `${SITE_URL}/${locale}`;

  return (
    <SiteFoot label={t("Footer")}>
      <Link href="/privacy">
        {t({
          description:
            "In the footer: leads to the page that says what a company sees about each person, and what only the person sees.",
          message: "Who sees what",
        })}
      </Link>
      <TalkToUs />
      {/* copied-on-purpose: words are read from the app that shows them. */}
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
        locales={locales}
        path={path}
      />
    </SiteFoot>
  );
}
