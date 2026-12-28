import { getAcademyName } from "@/lib/academy-name";
import { getPageProgress } from "@/lib/page-progress";
import { readSitePage, toCompany } from "@/lib/site";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getSiteProfile } from "@zoonk/core/brands/sites/site-content";
import {
  AcademyPartLinks,
  PartTitle,
  listAcademyParts,
} from "@zoonk/learner-web/company/academy-parts";
import { groupAcademy } from "@zoonk/learner-web/company/group-academy";
import { KeepFirst } from "@zoonk/learner-web/company/keep-first";
import { ProblemStart } from "@zoonk/learner-web/company/problem-start";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import {
  COMPANY_PAGE_MARK_CLASS,
  CompanyPageCoursesRoom,
  CompanyPageMain,
  CompanyPageOpening,
  CompanyPageTitle,
} from "@zoonk/ui/patterns/company-page/company-page";
import { getExtracted } from "next-intl/server";
import { Arrives } from "./arrives";
import { ArrivingParts } from "./arriving-parts";
import { JobList } from "./job-list";
import { MakingSteps } from "./making-steps";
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

  const [t, name, { jobs, news, page }, profile, progress] = await Promise.all([
    getExtracted(),
    getAcademyName({ company: site.name, locale: language }),
    readSitePage(site),
    getSiteProfile({ language, organizationId: site.organizationId }),
    getPageProgress({ language, site }),
  ]);

  const { writing } = profile;
  const academy = groupAcademy(profile);
  const { firstCourses, shelves } = academy;
  const { color } = site;
  const pictured = [...shelves.flatMap(({ courses }) => courses), ...firstCourses];

  const arriving =
    writing.isWriting ||
    profile.allCourses.length === 0 ||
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
      <CompanyPageMain>
        <CompanyPageOpening
          mark={<CompanyMark className={COMPANY_PAGE_MARK_CLASS} {...toCompany(site)} />}
        >
          <Arrives className="flex flex-col gap-1.5 lg:gap-2">
            <CompanyPageTitle>{name}</CompanyPageTitle>
            <KeepFirst arriving={arriving}>
              {page?.line && (
                <p className="text-muted-foreground text-lg text-balance lg:text-xl">{page.line}</p>
              )}
              <AcademyPartLinks shelves={shelves} />
            </KeepFirst>
          </Arrives>
        </CompanyPageOpening>
        <ArrivingParts
          arriving={arriving}
          parts={parts}
          progress={progress}
          room={
            writing.isWriting &&
            pictured.length === 0 && (
              <CompanyPageCoursesRoom>
                <MakingSteps website={site.website ?? site.name} />
              </CompanyPageCoursesRoom>
            )
          }
          since={writing.startedAt ?? page?.writtenAt ?? null}
        />
      </CompanyPageMain>
    </SitePageFrame>
  );
}
