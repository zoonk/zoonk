import { RecordFirstOpen } from "@/lib/first-open/record-first-open";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { isPrivateSite } from "@zoonk/core/brands/sites/private-site";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { CompanyPage, CompanyPageHeader } from "@zoonk/ui/patterns/company-page/company-page";
import { ClaimBanner } from "./claim-banner";
import { CompanyLook } from "./company-look";
import { PrivateBar } from "./private-bar";
import { SiteFooter } from "./site-footer";
import { SiteNavigation } from "./site-menu";

/** A company's public pages: its mark and name, its own pages and a way in. One nobody claimed has just its name. */
export function SitePageFrame({ children, site }: { children: React.ReactNode; site: LiveSite }) {
  return (
    <CompanyLook>
      <CompanyPage>
        {isPrivateSite(site) && <PrivateBar over="academy" />}
        {!site.claimed && (
          <>
            <RecordFirstOpen />
            <ClaimBanner />
          </>
        )}
        <CompanyPageHeader>
          {/* With very large text, what's beside the name goes under it. */}
          <div className="flex min-w-24 flex-1 lg:min-w-0 lg:flex-none">
            <CompanyHomeLink />
          </div>
          {site.claimed && <SiteNavigation />}
        </CompanyPageHeader>
        {children}
        <SiteFooter site={site} />
      </CompanyPage>
    </CompanyLook>
  );
}
