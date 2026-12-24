import { getAcademyName } from "@/lib/academy-name";
import { getPageProgress } from "@/lib/page-progress";
import { readSitePage, toCompany } from "@/lib/site";
import { getAcademy } from "@zoonk/core/brands/academy/get-academy";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import {
  AcademyPartLinks,
  PartTitle,
  listAcademyParts,
} from "@zoonk/learner-web/company/academy-parts";
import { KeepFirst } from "@zoonk/learner-web/company/keep-first";
import { ProblemStart } from "@zoonk/learner-web/company/problem-start";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { getExtracted } from "next-intl/server";
import { ArrivingParts } from "./arriving-parts";
import { JobList } from "./job-list";
import { NewsList } from "./news-list";
import { SitePageFrame } from "./site-page";

const HOME_JOBS = 3;
const HOME_NEWS = 3;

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
    ...listAcademyParts({ academy, arriving, color, coursesPath: "/courses" }),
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
              <AcademyPartLinks shelves={shelves} />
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
