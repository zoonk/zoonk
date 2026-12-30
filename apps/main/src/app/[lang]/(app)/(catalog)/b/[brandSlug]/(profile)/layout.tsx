import { BrandHeader } from "@/components/brands/brand-header";
import { ProfileNotFound, ProfilePage } from "@/components/brands/profile-page";
import { readBrand } from "@/lib/brands/read-brand";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { brandJsonLd, breadcrumbJsonLd } from "@/lib/public/structured-data";
import { getExtracted } from "next-intl/server";

type Props = LayoutProps<"/[lang]/b/[brandSlug]">;

/** A company on zoonk.com: who it is, then its lessons, products, jobs and people, all always there. */
export default async function BrandLayout({ children, params }: Props) {
  const [t, { brand, language }] = await Promise.all([getExtracted(), readBrand(params)]);

  if (!brand) {
    return <ProfileNotFound />;
  }

  const path = `/b/${brand.slug}`;
  const url = getLocalizedUrl({ href: path, language });

  return (
    <ProfilePage
      back={{ href: "/brands", label: t("Brands") }}
      brand={brand}
      header={<BrandHeader brand={brand} />}
      path={path}
      site={brand.url}
      structuredData={[
        breadcrumbJsonLd([
          { name: t("Brands"), url: getLocalizedUrl({ href: "/brands", language }) },
          { name: brand.name, url },
        ]),
        brandJsonLd({ brand, url }),
      ]}
      tabs={[
        { href: path, label: brand.isClaimed ? t("Lessons") : t("Courses"), segment: null },
        { href: `${path}/products`, label: t("Products"), segment: "products" },
      ]}
    >
      {children}
    </ProfilePage>
  );
}
