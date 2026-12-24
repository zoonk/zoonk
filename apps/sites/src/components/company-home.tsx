import { getAcademyName } from "@/lib/academy-name";
import { getPageProgress } from "@/lib/page-progress";
import { readSitePage, toCompany } from "@/lib/site";
import {
  type Academy,
  type AcademyCourse,
  getAcademy,
} from "@zoonk/core/brands/academy/get-academy";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { ProblemStart } from "@zoonk/learner-web/company/problem-start";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { ArrivingParts, KeepFirst } from "./arriving-parts";
import { CourseCard } from "./course-card";
import { HowToList } from "./how-to-list";
import { JobList } from "./job-list";
import { NewsList } from "./news-list";
import { SitePageFrame } from "./site-page";

const HOME_JOBS = 3;
const HOME_NEWS = 3;

type Shelf = Academy["shelves"][number];
type Guide = Shelf["guides"][number];

function PartTitle({ className, ...props }: React.ComponentProps<"h2">) {
  return (
    // oxlint-disable-next-line jsx-a11y/heading-has-content -- Each caller gives it its words.
    <h2 className={cn("text-section wrap-anywhere lg:text-2xl", className)} {...props} />
  );
}

async function getGuideTitle(product: string) {
  const t = await getExtracted();

  return t({
    description:
      "Over the numbered courses that teach one product to someone who has it. {product} is its name, like “Halden Pump”.",
    message: "How to use {product}",
    values: { product },
  });
}

const guideId = ({ product }: Guide) => `how-to-${product.slug}`;
const shelfId = (index: number) => `courses-${index + 1}`;

/** Where each part of the page is, for someone who knows what they came for. */
async function PartLinks({ shelves }: { shelves: readonly Shelf[] }) {
  const t = await getExtracted();

  const guides = await Promise.all(
    shelves
      .flatMap((shelf) => shelf.guides)
      .map(async (guide) => ({
        id: guideId(guide),
        title: await getGuideTitle(guide.product.name),
      })),
  );

  const groups = shelves.flatMap(({ courses, title }, index) =>
    title && courses.length > 0 && shelves.length > 1 ? [{ id: shelfId(index), title }] : [],
  );

  const parts = [...groups, ...guides];

  return (
    parts.length > 1 && (
      <nav
        aria-label={t({
          description: "Names the links that jump to each group of courses on a company's page.",
          message: "On this page",
        })}
        className="flex flex-wrap justify-center gap-2 pt-2"
      >
        {parts.map(({ id, title }) => (
          <a
            className={buttonVariants({ size: "sm", variant: "outline" })}
            href={`#${id}`}
            key={id}
          >
            {title}
          </a>
        ))}
      </nav>
    )
  );
}

function ShelfCourses({
  arriving,
  color,
  courses,
  id,
  title,
}: {
  arriving: boolean;
  color: string | null;
  courses: readonly AcademyCourse[];
  id: string;
  title: string | null;
}) {
  return (
    <section aria-label={title ?? undefined} className="flex scroll-mt-6 flex-col gap-6" id={id}>
      <KeepFirst arriving={arriving}>{title && <PartTitle>{title}</PartTitle>}</KeepFirst>
      <ul className="grid gap-6 lg:grid-cols-3 lg:gap-y-10">
        {courses.map((course, index) => (
          <li className={cn(index === 0 && "lg:col-span-2 lg:row-span-2")} key={course.id}>
            <CourseCard
              color={color}
              course={course}
              href={`/courses/${course.slug}`}
              size={index === 0 ? "lead" : "small"}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

async function GuideSection({ guide, wide }: { guide: Guide; wide: boolean }) {
  const id = guideId(guide);

  return (
    <section aria-labelledby={`${id}-title`} className="flex scroll-mt-6 flex-col gap-5" id={id}>
      <PartTitle id={`${id}-title`}>{await getGuideTitle(guide.product.name)}</PartTitle>
      <HowToList className={cn(wide && "lg:grid-cols-2")} courses={guide.courses} />
    </section>
  );
}

function Guides({ guides }: { guides: readonly Guide[] }) {
  return (
    <div className={cn("grid gap-10", guides.length > 1 && "lg:grid-cols-2")}>
      {guides.map((guide) => (
        <GuideSection guide={guide} key={guide.product.id} wide={guides.length === 1} />
      ))}
    </div>
  );
}

async function FirstCourses({
  color,
  courses,
}: {
  color: string | null;
  courses: readonly AcademyCourse[];
}) {
  const t = await getExtracted();

  return (
    <section className="flex flex-col gap-6">
      <PartTitle>
        {t({
          description:
            "Over the first courses for people who just got one of a company's products, one card for each.",
          message: "Get started",
        })}
      </PartTitle>
      <ul className="grid gap-6 lg:grid-cols-3 lg:gap-y-10">
        {courses.map((course) => (
          <li key={course.id}>
            <CourseCard
              color={color}
              course={course}
              eyebrow={course.product.name}
              href={`/courses/${course.slug}`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Column({ children }: { children: React.ReactNode }) {
  return <section className="max-w-form mx-auto flex w-full flex-col gap-5">{children}</section>;
}

/** A company's academy: its courses for each kind of customer, how to use what it sells, and the box. */
export async function CompanyHome({ site }: { site: LiveSite }) {
  const language = await getAppLocale();

  const [t, name, { jobs, news, page }, academy, progress] = await Promise.all([
    getExtracted(),
    getAcademyName({ company: site.name, locale: language }),
    readSitePage(site),
    getAcademy({ language, organizationId: site.organizationId }),
    getPageProgress({ language, site }),
  ]);

  const { firstCourses, shelves, writing } = academy;
  const { color } = site;
  const pictured = [...shelves.flatMap(({ courses }) => courses), ...firstCourses];

  const arriving =
    writing.isWriting ||
    academy.courses.length === 0 ||
    pictured.some(({ imageUrl }) => imageUrl === null);

  const parts = [
    ...shelves.flatMap(({ courses, guides, id, title }, index) => [
      courses.length > 0 && {
        content: (
          <ShelfCourses
            arriving={arriving}
            color={color}
            courses={courses}
            id={shelfId(index)}
            title={shelves.length > 1 ? title : null}
          />
        ),
        id,
      },
      guides.length > 0 && {
        content: (
          <KeepFirst arriving={arriving}>
            <Guides guides={guides} />
          </KeepFirst>
        ),
        id: `${id}-guides`,
      },
    ]),
    firstCourses.length > 0 && {
      content: <FirstCourses color={color} courses={firstCourses} />,
      id: "first-courses",
    },
    {
      content: (
        <Column>
          <KeepFirst arriving={arriving}>
            {pictured.length > 0 && (
              <PartTitle className="text-center">
                {t({
                  description:
                    "Under a company's courses, over a box where someone writes what they want to do instead.",
                  message: "Something else in mind?",
                })}
              </PartTitle>
            )}
          </KeepFirst>
          <ProblemStart companySlug={site.slug} example={page?.example ?? ""} />
        </Column>
      ),
      id: "box",
    },
    jobs.length > 0 && {
      content: (
        <Column>
          <PartTitle>{t("Jobs")}</PartTitle>
          <JobList jobs={jobs.slice(0, HOME_JOBS)} />
        </Column>
      ),
      id: "jobs",
    },
    news.length > 0 &&
      site.claimed && {
        content: (
          <Column>
            <PartTitle>{t("What’s new")}</PartTitle>
            <NewsList news={news.slice(0, HOME_NEWS)} />
          </Column>
        ),
        id: "news",
      },
  ].filter((part) => part !== false);

  return (
    <SitePageFrame home site={site}>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-12 px-(--page-gutter) pb-10 lg:gap-16 lg:px-8">
        <div
          className="flex flex-col items-center gap-3 text-center lg:-mb-6 lg:gap-4"
          data-slot="poster-words"
        >
          <CompanyMark className="size-12 lg:size-14" {...toCompany(site)} />
          <div className="flex flex-col gap-1.5 lg:gap-2">
            <h1 className="text-headline wrap-anywhere">{name}</h1>
            <KeepFirst arriving={arriving}>
              {page?.line && (
                <p className="text-muted-foreground text-lg text-balance lg:text-xl">{page.line}</p>
              )}
              <PartLinks shelves={shelves} />
            </KeepFirst>
          </div>
        </div>
        <ArrivingParts
          arriving={arriving}
          parts={parts}
          progress={progress}
          since={writing.startedAt ?? page?.writtenAt ?? null}
        />
      </main>
    </SitePageFrame>
  );
}
