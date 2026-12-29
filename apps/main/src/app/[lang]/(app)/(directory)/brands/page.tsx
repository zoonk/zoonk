import { getLocalizedAlternates, getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { itemListJsonLd } from "@/lib/public/structured-data";
import { listPublicBrands } from "@zoonk/core/brands/directory/list-brands";
import { listFollowedBrands } from "@zoonk/core/brands/following/list-followed-brands";
import { listFollowedPeople } from "@zoonk/core/people/following/list-followed-people";
import { Page, PageTitle } from "@zoonk/learn/_components/page";
import { BrandDirectory } from "@zoonk/learner-web/brands/brand-directory";
import { FollowedBrands, FollowedBrandsPending } from "@zoonk/learner-web/brands/followed-brands";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const language = await lang();
  const t = await getExtracted();

  const title = t({
    description: "A search result's title for the page that lists brands.",
    message: "Learn to use what you have, from who makes it",
  });

  return {
    alternates: getLocalizedAlternates({ href: "/brands", language }),
    description: t(
      "Find the brands you use and follow them. Say what you want to do, and get a short plan of lessons for it.",
    ),
    openGraph: getPageShareCardImage({ alt: title, href: "/brands", locale: language }),
    robots: { follow: true, index: true },
    title,
  };
}

async function Followed() {
  const language = await getAppLocale();

  const [followed, people] = await Promise.all([
    listFollowedBrands({ language }),
    listFollowedPeople(),
  ]);

  return (
    followed.status === "ready" && (
      <FollowedBrands
        brands={followed.following}
        people={people.status === "ready" ? people.people : []}
        products={followed.products}
      />
    )
  );
}

/** Every brand with a page, the same for everyone, under the ones the reader follows. */
export default async function BrandsPage() {
  const language = await getAppLocale();
  const [t, listed] = await Promise.all([getExtracted(), listPublicBrands({ language })]);

  return (
    <>
      <JsonLd
        items={[
          itemListJsonLd({
            items: listed
              .filter(({ isListed }) => isListed)
              .map(({ name, slug }) => ({
                name,
                url: getLocalizedUrl({ href: `/b/${slug}`, language }),
              })),
            name: t("Brands"),
            url: getLocalizedUrl({ href: "/brands", language }),
          }),
        ]}
      />
      <Page>
        <PageTitle>{t("Brands")}</PageTitle>
        {/* Its Markdown is written at release, and a company can leave before the next one. */}
        <div className="flex flex-col gap-7" data-markdown="skip">
          <BrandDirectory
            brands={listed.map(({ products: _products, ...brand }) => brand)}
            followed={
              <Suspense fallback={<FollowedBrandsPending />}>
                <Followed />
              </Suspense>
            }
          />
        </div>
      </Page>
    </>
  );
}
