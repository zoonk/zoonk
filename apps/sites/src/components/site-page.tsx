import { RecordFirstOpen } from "@/lib/first-open/record-first-open";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { ClaimBanner } from "./claim-banner";
import { SiteFooter } from "./site-footer";
import { SiteMenu, SiteNavigation } from "./site-menu";

/** A company's public page: its mark, its own pages and a way in. One nobody claimed has neither. */
export function SitePageFrame({ children, site }: { children: React.ReactNode; site: LiveSite }) {
  return (
    <div className={cn("bg-background flex min-h-dvh flex-col", FRAME_GUTTER_CLASS)}>
      {!site.claimed && (
        <>
          <RecordFirstOpen />
          <ClaimBanner />
        </>
      )}
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 px-(--page-gutter) lg:px-8">
        <CompanyHomeLink className="text-base" />
        {site.claimed && (
          <>
            <SiteNavigation />
            <SiteMenu />
          </>
        )}
      </header>
      {children}
      <SiteFooter site={site} />
    </div>
  );
}
