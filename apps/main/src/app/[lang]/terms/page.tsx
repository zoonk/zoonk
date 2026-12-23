import { LegalCompanyNumber } from "@/components/public/legal-company-number";
import { LegalDocument } from "@/components/public/legal-document";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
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
  const [t, language] = await Promise.all([getExtracted(), getAppLocale()]);

  return {
    alternates: getLocalizedAlternates({ href: "/terms", language }),
    description: t(
      "Read Zoonk’s terms of use to understand the rules and conditions for using our platform and services",
    ),
    title: t("Terms of Use"),
  };
}

export default async function Terms() {
  const locale = await getAppLocale();
  const { default: TermsOfService } = await TERMS[locale]();

  return (
    <LegalDocument pathname="/terms">
      <TermsOfService components={{ LegalCompanyNumber }} />
    </LegalDocument>
  );
}
