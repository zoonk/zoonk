"use client";

import { type FollowedBrand, type FollowedProduct } from "@zoonk/core/brands/directory/contract";
import { type FollowedPerson } from "@zoonk/core/people/following/contract";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { useExtracted } from "next-intl";
import { FollowedPersonCard } from "../people/followed-person-card";
import { BRAND_GRID_CLASS, BRAND_MARK_CLASS, BrandCard } from "./brand-card";
import { BrandMark } from "./brand-mark";
import { NewMark, getNewsHref, useNewsTitle } from "./brand-newness";
import { useIsFound } from "./brand-search-context";
import { type FollowTarget, sendNewsSeen } from "./follow-request";

export type FollowedBrandsProps = {
  brands: readonly FollowedBrand[];
  people: readonly FollowedPerson[];
  products: readonly FollowedProduct[];
};

/**
 * What someone follows, people after companies and the newest news first, each with that news in the
 * place of its line. It comes apart from the list of every brand, which is the same for everyone.
 */
export function FollowedBrandsList({ brands, people, products }: FollowedBrandsProps) {
  const t = useExtracted();
  const toNewsTitle = useNewsTitle();
  const isFound = useIsFound();
  const metPeople = people.filter(({ name }) => isFound({ name, productNames: [] }));

  const cards = [
    ...brands
      .filter((brand) => isFound(brand))
      .map((brand) => ({
        ...brand,
        href: getNewsHref(brand),
        isVerified: brand.isVerified,
        mark: <BrandMark brand={brand} className={BRAND_MARK_CLASS} />,
        target: { id: brand.id, kind: "brand" } satisfies FollowTarget,
      })),
    ...products
      .filter(({ brand, name }) => isFound({ name: brand.name, productNames: [name] }))
      .map((product) => ({
        ...product,
        href: product.isNew
          ? getNewsHref({ ...product, slug: product.brand.slug })
          : `/b/${product.brand.slug}/products/${product.slug}`,
        isVerified: false,
        mark: (
          <ProductMark className={BRAND_MARK_CLASS} image={product.imageUrl} name={product.name} />
        ),
        target: { id: product.id, kind: "product" } satisfies FollowTarget,
      })),
  ];

  return (
    (cards.length > 0 || metPeople.length > 0) && (
      <section className="flex flex-col gap-5" data-followed="">
        <PageSectionTitle>
          {t({
            description: "Over the brands, products and people the person follows.",
            message: "Following",
          })}
        </PageSectionTitle>
        <ul className={BRAND_GRID_CLASS}>
          {cards.map(({ href, id, isNew, isVerified, line, mark, name, news, target }) => (
            <li key={id}>
              <BrandCard
                end={isNew && <NewMark />}
                href={href}
                isVerified={isVerified}
                line={news ? toNewsTitle(news) : line}
                mark={mark}
                name={name}
                onClick={isNew ? () => sendNewsSeen(target) : undefined}
              />
            </li>
          ))}
          {metPeople.map((person) => (
            <li key={person.username}>
              <FollowedPersonCard person={person} />
            </li>
          ))}
        </ul>
      </section>
    )
  );
}
