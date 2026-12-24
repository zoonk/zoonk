import { getAcademyName } from "@/lib/academy-name";
import { RecordFirstOpen } from "@/lib/first-open/record-first-open";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { CompanyHomeLink } from "@zoonk/learner-web/company/company-home-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
import { cn } from "@zoonk/ui/lib/utils";
import { ClaimBanner } from "./claim-banner";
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
    <div className={cn("bg-background flex min-h-dvh flex-col", FRAME_GUTTER_CLASS)}>
      {!site.claimed && (
        <>
          <RecordFirstOpen />
          <ClaimBanner />
        </>
      )}
      <header className="flex h-16 shrink-0 items-center justify-between gap-4 px-(--page-gutter) lg:px-8">
        {home ? <span /> : <CompanyHomeLink className="text-base" label={name} />}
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
