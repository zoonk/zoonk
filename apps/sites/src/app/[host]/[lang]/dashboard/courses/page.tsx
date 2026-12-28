import { OtherCourses } from "@/components/dashboard/courses/other-courses";
import { PageCourses } from "@/components/dashboard/courses/page-courses";
import { DashboardRootPage } from "@/components/dashboard/dashboard-page";
import { ListPages } from "@/components/dashboard/list-pages";
import { PageLanguages } from "@/components/dashboard/your-page/page-languages";
import { readyOrMissing, toPageNumber, toSearchText } from "@/lib/dashboard-answer";
import { type BrandAcademy, getBrandAcademy } from "@zoonk/core/brands/academy/get-brand-academy";
import { listBrandCourses } from "@zoonk/core/brands/courses/list-brand-courses";
import { getBrandDashboard } from "@zoonk/core/brands/sites/get-dashboard";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { RowsSkeleton } from "@zoonk/learner-web/components/rows-skeleton";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PackageIcon, PlusIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[host]/[lang]/dashboard/courses">;

/** What the courses will be about, before the page has any. */
async function Products({ products }: Pick<BrandAcademy, "products">) {
  const t = await getExtracted();

  return (
    products.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Your products")}</PageSectionTitle>
        <ListGroup as="ul">
          {products.map(({ id, name }) => (
            <li key={id}>
              <ListRow>
                <ListRowIcon>
                  <PackageIcon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
              </ListRow>
            </li>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

async function Courses({ searchParams }: Pick<Props, "searchParams">) {
  const query = await searchParams;
  const language = toSearchText(query.language);

  const [t, academy, others] = await Promise.all([
    getExtracted(),
    getBrandAcademy({ language }).then(readyOrMissing),
    listBrandCourses({ page: toPageNumber(query.page) }).then(readyOrMissing),
  ]);

  const { color, hidden, howTo, languages, loose, pageId, products, topics, waiting } = academy;

  const isEmpty = [
    hidden,
    howTo,
    loose,
    others.courses,
    ...topics.map(({ courses }) => courses),
  ].every((list) => list.length === 0);

  if (isEmpty) {
    return <Products products={products} />;
  }

  return (
    <>
      <PageLanguages
        current={academy.language}
        pages={languages.map((code) => ({
          href: `/dashboard/courses?language=${code}`,
          language: code,
        }))}
      />
      <PageCourses
        color={color}
        key={academy.language}
        language={academy.language}
        saved={{ hidden, howTo, loose, pageId, topics }}
        waiting={waiting}
      >
        <OtherCourses courses={others.courses} />
        <ListPages
          label={t("Pages of courses")}
          page={others.page}
          pages={others.pages}
          toHref={(number) => `/dashboard/courses?language=${academy.language}&page=${number}`}
        />
      </PageCourses>
    </>
  );
}

/** Writing one of its own takes a plan. */
async function NewCourseAction() {
  const [t, { subscribed }] = await Promise.all([
    getExtracted(),
    getBrandDashboard().then(readyOrMissing),
  ]);

  return subscribed ? (
    <LearnLink className={buttonVariants({ variant: "outline" })} href="/dashboard/courses/new">
      <PlusIcon aria-hidden="true" data-icon="inline-start" />
      {t("New course")}
    </LearnLink>
  ) : null;
}

export default async function CoursesPage({ searchParams }: Props) {
  const t = await getExtracted();

  return (
    <DashboardRootPage
      action={
        <Suspense fallback={null}>
          <NewCourseAction />
        </Suspense>
      }
      className="gap-10"
      measure="column"
      title={t("Courses")}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Courses searchParams={searchParams} />
      </Suspense>
    </DashboardRootPage>
  );
}
