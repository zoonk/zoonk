import { ClaimLink } from "@/components/brands/claim-link";
import { getBrandMetadata } from "@/lib/brands/brand-metadata";
import { readBrand } from "@/lib/brands/read-brand";
import { PEOPLE_PAGE_SIZE, listCompanyPeople } from "@zoonk/core/people/public/list-people";
import { NoPeople } from "@zoonk/learner-web/company/profile-empties";
import { PeopleList } from "@zoonk/learner-web/people/people-list";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/b/[brandSlug]/people">;

// copied-on-purpose: Next.js reads a route's settings from its own file.
export const ensureStatic = "navigation";
export const instant = { unstable_disableValidation: true };

export { getBrandTabStaticParams as generateStaticParams } from "@/data/catalog/catalog-static-params";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await getExtracted();

  return getBrandMetadata({
    describe: async (brand) => ({
      isIndexed: (await listCompanyPeople({ brandSlug: brand.slug })).length > 0,
      title: t({
        description: "A page's title in its tab: who works at a company. {brand} is its name.",
        message: "People at {brand}",
        values: { brand: brand.name },
      }),
    }),
    params,
    tab: "/people",
  });
}

export default async function BrandPeoplePage({ params }: Props) {
  const { brand } = await readBrand(params);

  if (!brand) {
    return null;
  }

  const people = await listCompanyPeople({ brandSlug: brand.slug });

  return people.length > 0 ? (
    <PeopleList
      isWhole={people.length < PEOPLE_PAGE_SIZE}
      people={people}
      place={{ brandSlug: brand.slug }}
    />
  ) : (
    <NoPeople
      action={!brand.isClaimed && <ClaimLink />}
      isClaimed={brand.isClaimed}
      name={brand.name}
    />
  );
}
