import { SitePage } from "@/components/site-page";
import { getAppLocale } from "@/i18n/locale";
import { getPageMetadata } from "@/lib/page-metadata";
import { LegalArticle } from "@zoonk/ui/components/legal-article";
import { DEFAULT_LOCALE, type SupportedLocale } from "@zoonk/utils/locale";
import { type MDXModule } from "mdx/types";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import CompanyTerms from "./en.mdx";

/** A language whose file isn't here yet reads the English one. */
const TRANSLATIONS: Partial<Record<SupportedLocale, () => Promise<MDXModule>>> = {};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page with what a company agrees to, in search results.",
      message:
        "What your company agrees to when it has a page on Zoonk: people’s data, email, prices, and canceling.",
    }),
    href: "/terms",
    title: t("Terms for companies"),
  });
}

export default async function TermsPage() {
  const locale = await getAppLocale();
  const translation = await TRANSLATIONS[locale]?.();
  const Terms = translation?.default ?? CompanyTerms;

  return (
    <SitePage closing={false} tone="paper">
      <LegalArticle lang={translation ? undefined : DEFAULT_LOCALE}>
        <Terms />
      </LegalArticle>
    </SitePage>
  );
}
