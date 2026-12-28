import { ClaimLink } from "@/components/brands/claim-link";
import { getBrandTabStaticParams } from "@/data/catalog/catalog-static-params";
import { getBrandPageMetadata } from "@/lib/brands/brand-metadata";
import { readBrand } from "@/lib/brands/read-brand";
import { NoPeople } from "@zoonk/learner-web/company/profile-empties";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/people">;

export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return getBrandTabStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { brand, language } = await readBrand(params);

  if (!brand) {
    return getNotFoundMetadata();
  }

  const t = await getExtracted();

  return getBrandPageMetadata({
    href: `/b/${brand.slug}/people`,
    isIndexed: false,
    language,
    title: t({
      description: "A page's title in its tab: who works at a company. {brand} is its name.",
      message: "People at {brand}",
      values: { brand: brand.name },
    }),
  });
}

export default async function BrandPeoplePage({ params }: Props) {
  const { brand } = await readBrand(params);

  return (
    brand && (
      <NoPeople
        action={!brand.isClaimed && <ClaimLink />}
        isClaimed={brand.isClaimed}
        name={brand.name}
      />
    )
  );
}
