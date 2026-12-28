import { CompanyPage } from "@/components/company-page";
import { formatReleaseDay } from "@/components/news-list";
import { ProductCourses } from "@/components/product-courses";
import { getPublicPageMetadata } from "@/lib/public-page-metadata";
import { getCompanySite, readSitePage } from "@/lib/site";
import { type BrandProduct } from "@zoonk/core/brands/directory/contract";
import { getSiteProduct } from "@zoonk/core/brands/sites/site-content";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { ProblemStart } from "@zoonk/learner-web/company/problem-start";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { ProductMark } from "@zoonk/ui/components/company-mark";
import { SparklesIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/products/[productSlug]">;

async function readProduct(params: Props["params"]) {
  const [{ productSlug }, site, language] = await Promise.all([
    params,
    getCompanySite(),
    getAppLocale(),
  ]);

  const [product, { page }] = await Promise.all([
    getSiteProduct({ language, organizationId: site.organizationId, productSlug }),
    readSitePage(site),
  ]);

  return { example: page?.example ?? "", line: product?.line ?? undefined, product, site };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { line, product, site } = await readProduct(params);

  return product
    ? getPublicPageMetadata({
        description: line,
        path: `/products/${product.slug}`,
        site,
        title: product.name,
      })
    : { robots: { index: false } };
}

async function Releases({ updates }: Pick<BrandProduct, "updates">) {
  const t = await getExtracted();

  const days = await Promise.all(
    updates.map(({ isMonthOnly, publishedAt }) =>
      formatReleaseDay({
        isThisYear: new Date(publishedAt).getUTCFullYear() === new Date().getUTCFullYear(),
        releasedMonthOnly: isMonthOnly,
        releasedOn: publishedAt,
      }),
    ),
  );

  return (
    <section className="flex flex-col gap-5">
      <h2 className="text-section lg:text-2xl">{t("What’s new")}</h2>
      <ListGroup>
        {updates.map((update, index) => (
          <ListRow key={update.id}>
            <ListRowIcon>
              <SparklesIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{update.title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{days[index]}</ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
    </section>
  );
}

async function Product({ params }: Pick<Props, "params">) {
  const { example, line, product, site } = await readProduct(params);

  if (!product) {
    notFound();
  }

  const { courses, imageUrl, name, updates } = product;

  return (
    <CompanyPage
      line={line}
      mark={imageUrl && <ProductMark className="size-12 lg:size-14" image={imageUrl} name={name} />}
      list={courses.length === 0}
      title={name}
    >
      {courses.length > 0 ? (
        <ProductCourses color={site.color} courses={courses} />
      ) : (
        <ProblemStart companySlug={site.slug} example={example} />
      )}
      {updates.length > 0 && <Releases updates={updates} />}
    </CompanyPage>
  );
}

export default function ProductPage({ params }: Props) {
  return (
    <Suspense>
      <Product params={params} />
    </Suspense>
  );
}
