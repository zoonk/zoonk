import { ProfileNotFound, ProfilePage } from "@/components/brands/profile-page";
import { readProduct } from "@/lib/brands/read-brand";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { breadcrumbJsonLd } from "@/lib/public/structured-data";
import { siteUrl } from "@zoonk/core/brands/sites/site-url";
import { ProductHeader } from "@zoonk/learner-web/profile/product-header";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { getExtracted } from "next-intl/server";

type Props = LayoutProps<"/[lang]/b/[brandSlug]/products/[productSlug]">;

/** One of a company's products: what it's for, then what people learn to do with it, all always there. */
export default async function ProductLayout({ children, params }: Props) {
  const [t, { language, product }] = await Promise.all([getExtracted(), readProduct(params)]);

  if (!product) {
    return <ProfileNotFound />;
  }

  const { brand, id, name, slug } = product;
  const home = `/b/${brand.slug}`;
  const path = `${home}/products/${slug}`;
  const toUrl = (href: string) => getLocalizedUrl({ href, language });

  return (
    <ProfilePage
      back={{ href: `${home}/products`, label: brand.name }}
      brand={brand}
      header={<ProductHeader product={product} />}
      path={path}
      product={{ id, name }}
      site={brand.isClaimed ? siteUrl({ path: `/products/${slug}`, slug: brand.slug }) : null}
      tabs={[
        {
          href: path,
          label: t({
            description: "A tab on a product's page: what it is and what people do with it.",
            message: "About",
          }),
          segment: null,
        },
        {
          href: `${path}/updates`,
          label: t({
            description: "A tab on a product's page: what's new in it.",
            message: "Updates",
          }),
          segment: "updates",
        },
        { href: `${path}/jobs`, label: t("Jobs"), segment: "jobs" },
        { href: `${path}/people`, label: t("People"), segment: "people" },
      ]}
    >
      <JsonLd
        items={[
          breadcrumbJsonLd([
            { name: t("Brands"), url: toUrl("/brands") },
            { name: brand.name, url: toUrl(home) },
            { name, url: toUrl(path) },
          ]),
        ]}
      />
      {children}
    </ProfilePage>
  );
}
