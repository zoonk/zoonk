import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { getPageMetadata } from "@/lib/page-metadata";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { LegalArticle } from "@zoonk/ui/components/legal-article";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type MDXModule } from "mdx/types";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

const IN_ENGLISH = async (): Promise<MDXModule> => import("./en.mdx");

/** Every other language reads the English ones until they're translated. */
const TRANSLATIONS: Partial<Record<SupportedLocale, () => Promise<MDXModule>>> = {
  en: IN_ENGLISH,
  pt: async () => import("./pt.mdx"),
};

export async function getTermsMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return getPageMetadata({
    description: t({
      description: "The page with what a company agrees to, in search results.",
      message:
        "What your company agrees to when it trains its people on Zoonk: what it sees and can’t use, prices, what’s whose and how it ends.",
    }),
    href: "/terms",
    title: t({
      description:
        "Title of the page with what a company agrees to when it trains its people here.",
      message: "Terms for teams",
    }),
  });
}

/** It says no amount, so it's the same in every currency. */
export async function TermsPage() {
  const locale = await getAppLocale();
  const { default: Terms } = await (TRANSLATIONS[locale] ?? IN_ENGLISH)();

  return (
    <div className="st flex min-h-dvh flex-col overflow-x-clip" data-slot="public-page">
      <SiteHeader current="/terms" tone="paper" />
      <main className="flex-1" lang={TRANSLATIONS[locale] ? undefined : "en"}>
        <LegalArticle>
          <Terms />
        </LegalArticle>
      </main>
      <SiteFooter path="/terms" />
    </div>
  );
}
