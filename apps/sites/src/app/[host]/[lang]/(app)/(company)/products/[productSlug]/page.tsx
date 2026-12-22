import { formatReleaseDay } from "@/components/news-list";
import { StarterList } from "@/components/starter-list";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite } from "@/lib/site";
import { type SiteProductPage, getSiteProduct } from "@zoonk/core/brands/sites/site-content";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  Page,
  PageHeader,
  PageHeaderContent,
  PageSection,
  PageSectionTitle,
  PageTitle,
} from "@zoonk/learn/_components/page";
import { ProductMark } from "@zoonk/learn/company/company-mark";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { PageNotFound } from "@zoonk/learner-web/components/learn/page-not-found";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { SparklesIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/products/[productSlug]">;

async function readProduct(params: Props["params"]) {
  const [{ productSlug }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const product = await getSiteProduct({
    language,
    organizationId: site.organizationId,
    productSlug,
  });

  return { product, site };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { product, site } = await readProduct(params);

  return product
    ? getPublicPageMetadata({ path: `/products/${product.slug}`, site, title: product.name })
    : { robots: { index: false } };
}

async function Releases({ releases }: Pick<SiteProductPage, "releases">) {
  const t = await getExtracted();
  const days = await Promise.all(releases.map((release) => formatReleaseDay(release)));

  return (
    <PageSection>
      <PageSectionTitle>{t("What’s new")}</PageSectionTitle>
      <ListGroup>
        {releases.map((release, index) => (
          <ListRow key={release.id}>
            <ListRowIcon>
              <SparklesIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{release.name}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{days[index]}</ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

function ProductTitle({ product }: { product: SiteProductPage }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ProductMark className="size-9" image={product.imageUrl} name={product.name} />
      <PageTitle>{product.name}</PageTitle>
    </div>
  );
}

async function Product({ params }: Pick<Props, "params">) {
  const [t, { product, site }] = await Promise.all([getExtracted(), readProduct(params)]);
  const bar = <LearnPageBar back={{ href: "/products", label: t("Products") }} />;

  if (!product) {
    return (
      <>
        {bar}
        <PageNotFound />
      </>
    );
  }

  return (
    <>
      {bar}
      <Page>
        <PageHeader>
          <PageHeaderContent>
            <ProductTitle product={product} />
          </PageHeaderContent>
        </PageHeader>
        {product.uses.length > 0 && (
          <PageSection>
            <PageSectionTitle>
              {t({
                description:
                  "Title over a list of things people learn to do with what a company makes, each starting with a verb, like “Ship your first app”.",
                message: "Learn to",
              })}
            </PageSectionTitle>
            <StarterList companySlug={site.slug} starters={product.uses} />
          </PageSection>
        )}
        {product.releases.length > 0 && <Releases releases={product.releases} />}
      </Page>
    </>
  );
}

export default function ProductPage({ params }: Props) {
  return (
    <Suspense>
      <Product params={params} />
    </Suspense>
  );
}
