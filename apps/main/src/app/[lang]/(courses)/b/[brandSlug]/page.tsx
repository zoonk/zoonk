import { BrandProfilePage } from "@/components/brands/brand-profile-page";
import { PublicNotFound } from "@/components/public/public-not-found";
import { getBrandStaticParams } from "@/data/catalog/catalog-static-params";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getBrandProfile } from "@zoonk/core/brands/directory/get-brand-profile";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]">;

/** The same for everyone, so a missing brand answers a real 404; Follow reads the learner in the browser. */
export const ensureStatic = "navigation";

/** One static answer, as a course's page is, so it reads its address outside any boundary. */
export const instant = { unstable_disableValidation: true };

export async function generateStaticParams({ params }: { params: { lang: string } }) {
  return getBrandStaticParams(params.lang);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brandSlug, lang } = await params;
  const language = getSupportedLocaleFromLanguage(lang);
  const brand = await getBrandProfile({ brandSlug, language });

  if (!brand) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return {
    alternates: { canonical: getLocalizedUrl({ href: `/b/${brand.slug}`, language }) },
    description:
      brand.line ??
      t(
        "Say what you want to do with {brand}, and get a short plan of lessons for it. Start free.",
        { brand: brand.name },
      ),
    robots: { follow: true, index: brand.kind === "zoonk" || brand.example !== null },
    title: t({
      description: "A search result's title for a brand's page. {brand} is its name.",
      message: "Learn to use {brand}",
      values: { brand: brand.name },
    }),
  };
}

export default async function BrandPage({ params }: Props) {
  const { brandSlug, lang } = await params;

  const brand = await getBrandProfile({
    brandSlug,
    language: getSupportedLocaleFromLanguage(lang),
  });

  if (!brand) {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  return <BrandProfilePage brand={brand} />;
}
