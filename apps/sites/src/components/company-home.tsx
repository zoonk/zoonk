import { type LiveSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { getSiteProfile } from "@zoonk/core/brands/sites/site-content";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CompanyPageMain } from "@zoonk/ui/patterns/company-page/company-page";
import { CompanyFront } from "./company-front";

/** The home of a company's own site. */
export async function CompanyHome({ site }: { site: LiveSite }) {
  const { claimed, color, name, organizationId, slug, website } = site;
  const place = { language: await getAppLocale(), organizationId };
  const [page, profile] = await Promise.all([getSitePage(place), getSiteProfile(place)]);

  return (
    <CompanyPageMain>
      <CompanyFront
        color={color}
        company={claimed && !isPrivateSite(site) ? { name, slug } : null}
        courses={profile.allCourses}
        home=""
        lessons={profile.companyCourses}
        links={profile.links}
        products={profile.products}
        title={page?.line ?? name}
        topics={profile.topics}
        website={website}
      />
    </CompanyPageMain>
  );
}
