import { RecordFirstOpen } from "@/lib/first-open/record-first-open";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { CompanyPage, CompanyPageHeader } from "@zoonk/ui/patterns/company-page/company-page";
import { ClaimBanner } from "./claim-banner";
import { SiteFooter } from "./site-footer";
import { SiteMenu, SiteNavigation } from "./site-menu";

/** A company's public page: its mark, its own pages and a way in. One nobody claimed has neither. */
export function SitePageFrame({ children, site }: { children: React.ReactNode; site: LiveSite }) {
  return (
    <CompanyPage>
      {!site.claimed && (
        <>
          <RecordFirstOpen />
          <ClaimBanner />
        </>
      )}
      <CompanyPageHeader>
        <CompanyHomeLink className="text-base" />
        {site.claimed && (
          <>
            <SiteNavigation />
            <SiteMenu />
          </>
        )}
      </CompanyPageHeader>
      {children}
      <SiteFooter site={site} />
    </CompanyPage>
  );
}
