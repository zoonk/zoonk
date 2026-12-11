import { LegalCompanyNumber } from "@/components/public/legal-company-number";
import { LegalDocument } from "@/components/public/legal-document";
import { getAppLocale } from "@/i18n/locale";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type MDXModule } from "mdx/types";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export const ensureStatic = "navigation";

const POLICIES: Record<SupportedLocale, () => Promise<MDXModule>> = {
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
      "Read Zoonk's privacy policy to understand how we use and protect your personal information.",
    ),
    title: t("Privacy Policy"),
  };
}

export default async function Privacy() {
  const locale = await getAppLocale();
  const { default: PrivacyPolicy } = await POLICIES[locale]();

  return (
    <>
      <PageStyles file="[lang]/privacy/page.tsx" />
      <LegalDocument pathname="/privacy">
        <PrivacyPolicy components={{ LegalCompanyNumber }} />
      </LegalDocument>
    </>
  );
}
