import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Page, PageHeader, PageHeaderContent, PageTitle } from "@zoonk/learn/_components/page";
import { PageNotFound } from "@zoonk/learner-web/components/learn/page-not-found";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

export async function generateMetadata(): Promise<Metadata> {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  return getPublicPageMetadata({ path: "/products", site, title: t("Products") });
}

async function Products() {
  const [t, site] = await Promise.all([getExtracted(), getCompanySite()]);
  const { products } = await readSitePage(site);

  if (products.length === 0) {
    return <PageNotFound />;
  }

  return (
    <Page>
      <PageHeader>
        <PageHeaderContent>
          <PageTitle>{t("Products")}</PageTitle>
        </PageHeaderContent>
      </PageHeader>
      <ListGroup>
        {products.map((product) => (
          <ListRowLink href={`/products/${product.slug}`} key={product.id}>
            <ListRowLeading>
              <ProductMark image={product.imageUrl} name={product.name} />
            </ListRowLeading>
            <ListRowContent className="py-3">
              <ListRowTitle>{product.name}</ListRowTitle>
              {product.line && <ListRowDescription>{product.line}</ListRowDescription>}
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </Page>
  );
}

export default function ProductsPage() {
  return (
    <Suspense>
      <Products />
    </Suspense>
  );
}
