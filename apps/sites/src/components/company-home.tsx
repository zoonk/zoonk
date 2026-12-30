import { getAcademyName } from "@/lib/academy-name";
import { type LiveSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { getSiteProfile } from "@zoonk/core/brands/sites/site-content";
import { CourseFinder } from "@zoonk/learner-web/company/course-finder";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { SocialLinks } from "@zoonk/learner-web/profile/profile-facts";
import { CompanyPageMain, CompanyPageTitle } from "@zoonk/ui/patterns/company-page/company-page";

/** A company's page: what it offers, then every course, found by its topic or by a few words. */
export async function CompanyHome({ site }: { site: LiveSite }) {
  const language = await getAppLocale();
  const place = { language, organizationId: site.organizationId };

  const [name, page, { allCourses: courses, links, topics }] = await Promise.all([
    getAcademyName({ company: site.name, locale: language }),
    getSitePage(place),
    getSiteProfile(place),
  ]);

  return (
    <CompanyPageMain>
      <CompanyPageTitle end={<SocialLinks className="shrink-0" links={links} />}>
        {page?.line ?? name}
      </CompanyPageTitle>
      <CourseFinder
        color={site.color}
        companySlug={site.slug}
        courses={courses}
        home=""
        topics={topics}
      />
    </CompanyPageMain>
  );
}
