import { getAcademyName } from "@/lib/academy-name";
import { getPageProgress } from "@/lib/page-progress";
import { type LiveSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { getSiteProfile } from "@zoonk/core/brands/sites/site-content";
import { KeepFirst } from "@zoonk/learner-web/company/keep-first";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CompanyLinks } from "@zoonk/learner-web/profile/profile-facts";
import {
  CompanyPageCoursesRoom,
  CompanyPageMain,
  CompanyPageTitle,
} from "@zoonk/ui/patterns/company-page/company-page";
import { CompanyCourses } from "./company-courses";
import { MakingSteps } from "./making-steps";

/** A company's academy: what it offers, then every course, found by its topic or by a few words. */
export async function CompanyHome({ site }: { site: LiveSite }) {
  const language = await getAppLocale();
  const place = { language, organizationId: site.organizationId };

  const [name, page, { allCourses: courses, links, topics, writing }, progress] = await Promise.all(
    [
      getAcademyName({ company: site.name, locale: language }),
      getSitePage(place),
      getSiteProfile(place),
      getPageProgress({ language, site }),
    ],
  );

  const arriving =
    writing.isWriting || courses.length === 0 || courses.some(({ imageUrl }) => imageUrl === null);

  return (
    <CompanyPageMain>
      <KeepFirst arriving={arriving}>
        <CompanyPageTitle end={<CompanyLinks className="shrink-0" links={links} />}>
          {page?.line ?? name}
        </CompanyPageTitle>
      </KeepFirst>
      <CompanyCourses
        arriving={arriving}
        color={site.color}
        companySlug={site.slug}
        courses={courses}
        home=""
        progress={progress}
        room={
          writing.isWriting && (
            <CompanyPageCoursesRoom>
              <MakingSteps website={site.website ?? site.name} />
            </CompanyPageCoursesRoom>
          )
        }
        since={writing.startedAt ?? page?.writtenAt ?? null}
        topics={topics}
      />
    </CompanyPageMain>
  );
}
