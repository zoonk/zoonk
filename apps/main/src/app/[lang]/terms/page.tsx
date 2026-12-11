import { LegalCompanyNumber } from "@/components/public/legal-company-number";
import { LegalDocument } from "@/components/public/legal-document";
import { getAppLocale } from "@/i18n/locale";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type MDXModule } from "mdx/types";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

const TERMS: Record<SupportedLocale, () => Promise<MDXModule>> = {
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

  return {
    description: t(
      "Read Zoonk's terms of use to understand the rules and conditions for using our platform and services",
    ),
    title: t("Terms of Use"),
  };
}

export default async function Terms() {
  const locale = await getAppLocale();
  const { default: TermsOfService } = await TERMS[locale]();

  return (
    <>
      <PageStyles file="[lang]/terms/page.tsx" />
      <LegalDocument pathname="/terms">
        <TermsOfService components={{ LegalCompanyNumber }} />
      </LegalDocument>
    </>
  );
}
