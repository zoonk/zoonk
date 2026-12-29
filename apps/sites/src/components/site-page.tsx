import { getAcademyName } from "@/lib/academy-name";
import { RecordFirstOpen } from "@/lib/first-open/record-first-open";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CompanyPage, CompanyPageHeader } from "@zoonk/ui/patterns/company-page/company-page";
import { ClaimBanner } from "./claim-banner";
import { PrivateBar } from "./private-bar";
import { SiteFooter } from "./site-footer";
import { SiteNavigation } from "./site-menu";

/** A company's public pages: its mark and name, its own pages and a way in. One nobody claimed has just its name. */
export async function SitePageFrame({
  children,
  site,
}: {
  children: React.ReactNode;
  site: LiveSite;
}) {
  const name = await getAcademyName({ company: site.name, locale: await getAppLocale() });

  return (
    <CompanyPage>
      {isPrivateSite(site) && <PrivateBar over="academy" />}
      {!site.claimed && (
        <>
          <RecordFirstOpen />
          <ClaimBanner />
        </>
      )}
      <CompanyPageHeader>
        <CompanyHomeLink label={name} />
        {site.claimed && <SiteNavigation />}
      </CompanyPageHeader>
      {children}
      <SiteFooter site={site} />
    </CompanyPage>
  );
}
