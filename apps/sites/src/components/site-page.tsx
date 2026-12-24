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
import { SiteMenu, SiteNavigation } from "./site-menu";

/** A company's public page: its mark, its own pages and a way in. One nobody claimed has just its mark. */
export async function SitePageFrame({
  children,
  home = false,
  site,
}: {
  children: React.ReactNode;
  /** The home page draws the company's mark and name itself, large. */
  home?: boolean;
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
        {home ? <span /> : <CompanyHomeLink className="text-base" label={name} />}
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
