import { CompanyPage } from "@/components/company-page";
import { ProductCourses } from "@/components/product-courses";
import { ProductLeading } from "@/components/product-leading";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import { getSiteProfile } from "@zoonk/core/brands/sites/site-content";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/products", site, title: t("Products") });
}

async function Products() {
  const [t, site, language] = await Promise.all([getExtracted(), getCompanySite(), getAppLocale()]);

  const [{ products }, { allCourses }] = await Promise.all([
    readSitePage(site),
    getSiteProfile({ language, organizationId: site.organizationId }),
  ]);

  if (products.length === 0) {
    notFound();
  }

  const byProduct = Map.groupBy(allCourses, ({ product }) => product.id);
  const taught = products.filter(({ id }) => byProduct.has(id));
  const others = products.filter(({ id }) => !byProduct.has(id));
  const pictured = others.some(({ imageUrl }) => imageUrl !== null);

  return (
    <CompanyPage list={taught.length === 0} title={t("Products")}>
      {taught.map(({ id, imageUrl, line, name, slug }) => (
        <section aria-labelledby={id} className="flex flex-col gap-6" key={id}>
          <div className="flex items-center gap-4">
            {imageUrl && <ProductMark className="size-12" image={imageUrl} name={name} />}
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="text-section wrap-anywhere lg:text-2xl" id={id}>
                <Link
                  className="focus-visible:ring-ring/50 hit-area relative rounded-md decoration-1 underline-offset-4 outline-none hover:underline focus-visible:ring-[3px]"
                  href={`/products/${slug}`}
                >
                  {name}
                </Link>
              </h2>
              {line && <p className="text-muted-foreground">{line}</p>}
            </div>
          </div>
          <ProductCourses color={site.color} courses={byProduct.get(id) ?? []} />
        </section>
      ))}
      {others.length > 0 && (
        <ListGroup>
          {others.map(({ id, imageUrl, line, name, slug }) => (
            <ListRowLink href={`/products/${slug}`} key={id}>
              {pictured && <ProductLeading image={imageUrl} name={name} />}
              <ListRowContent className="py-3">
                <ListRowTitle>{name}</ListRowTitle>
                {line && <ListRowDescription>{line}</ListRowDescription>}
              </ListRowContent>
            </ListRowLink>
          ))}
        </ListGroup>
      )}
    </CompanyPage>
  );
}

export default function ProductsPage() {
  return (
    <Suspense>
      <Products />
    </Suspense>
  );
}
