import { SitePage } from "@/components/site-page";
import { getAppLocale } from "@/i18n/locale";
import { getPageMetadata } from "@/lib/page-metadata";
import { LegalArticle } from "@zoonk/ui/components/legal-article";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type MDXModule } from "mdx/types";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

const TRANSLATIONS: Record<SupportedLocale, () => Promise<MDXModule>> = {
  de: async () => import("./de.mdx"),
  en: async () => import("./en.mdx"),
  es: async () => import("./es.mdx"),
  fr: async () => import("./fr.mdx"),
  it: async () => import("./it.mdx"),
  ja: async () => import("./ja.mdx"),
  ko: async () => import("./ko.mdx"),
  pl: async () => import("./pl.mdx"),
  pt: async () => import("./pt.mdx"),
  tr: async () => import("./tr.mdx"),
};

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
  const { default: CompanyTerms } = await TRANSLATIONS[locale]();

  return (
    <SitePage closing={false} tone="paper">
      <LegalArticle>
        <CompanyTerms />
      </LegalArticle>
    </SitePage>
  );
}
