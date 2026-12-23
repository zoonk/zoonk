import { LegalCompanyNumber } from "@/components/public/legal-company-number";
import { LegalDocument } from "@/components/public/legal-document";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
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
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  return {
    alternates: getLocalizedAlternates({ href: "/privacy", language }),
    description: t(
      "Read Zoonk’s privacy policy to understand how we use and protect your personal information.",
    ),
    title: t("Privacy Policy"),
  };
}

export default async function Privacy() {
  const locale = await getAppLocale();
  const { default: PrivacyPolicy } = await POLICIES[locale]();

  return (
    <LegalDocument pathname="/privacy">
      <PrivacyPolicy components={{ LegalCompanyNumber }} />
    </LegalDocument>
  );
}
