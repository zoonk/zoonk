import { type LiveSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getSiteProfile } from "@zoonk/core/brands/sites/site-content";
import { CompanyLessons } from "@zoonk/learner-web/company/company-lessons";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { SocialLinks } from "@zoonk/learner-web/profile/profile-facts";
import { CompanyPageMain, CompanyPageTitle } from "@zoonk/ui/patterns/company-page/company-page";

/** A company's page: what it offers in one line, then its lessons, its product leading. */
export async function CompanyHome({ site }: { site: LiveSite }) {
  const { claimed, color, name, organizationId, slug, website } = site;
  const place = { language: await getAppLocale(), organizationId };
  const [page, profile] = await Promise.all([getSitePage(place), getSiteProfile(place)]);

  return (
    <CompanyPageMain>
      <CompanyPageTitle
        end={<SocialLinks className="shrink-0 max-lg:hidden" links={profile.links} />}
      >
        {page?.line ?? name}
      </CompanyPageTitle>
      <CompanyLessons
        color={color}
        company={claimed && !isPrivateSite(site) ? { name, slug } : null}
        courses={profile.allCourses}
        home=""
        lessons={profile.companyCourses}
        products={profile.products}
        topics={profile.topics}
        website={website}
      />
      {/* A phone's first screen belongs to the product, so where else the company is comes last. */}
      <SocialLinks className="pt-10 lg:hidden" links={profile.links} />
    </CompanyPageMain>
  );
}
