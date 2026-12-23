import { MarketingNav } from "@/components/marketing/marketing-menus";
import { MarketingSheet } from "@/components/marketing/marketing-sheet";
import { getMarketingPlace } from "@/lib/public/marketing-place";
import { CurrentPageLoginLink } from "@zoonk/learner-web/components/current-page-login-link";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { FloatingStartLink } from "./page-start";
import { PublicBarAccount, PublicBarStart } from "./public-bar-learner";
import { PublicTopBar, SiteHomeLink } from "./public-top-bar";
import { PublicVisitorActions } from "./public-visitor-actions";

/** The phone sheet's two ways in, for a visitor: a learner already has their way back in the header. */
export async function SheetWaysIn() {
  const t = await getExtracted();

  return (
    <div className="st-sheet-foot st-visitor-only">
      <CurrentPageLoginLink className="st-button st-button-ghost">
        {t("Log in")}
      </CurrentPageLoginLink>
      <FloatingStartLink className="st-button">{t("Build my plan")}</FloatingStartLink>
    </div>
  );
}

/** Static: a visitor's bar is in the HTML, and the learner summary in the browser swaps in a learner's. */
export function PublicHeader({
  hideStart,
  menus = true,
  ownStart,
  pathname,
  tone,
}: {
  hideStart?: boolean;
  menus?: boolean;
  ownStart?: boolean;
  pathname?: string;
  tone?: Tone;
}) {
  const place = getMarketingPlace(pathname);

  return (
    <PublicTopBar
      actions={
        <>
          <PublicBarAccount
            visitor={<PublicVisitorActions hideStart={hideStart} ownStart={ownStart} />}
          />
          {menus && <MarketingSheet {...place} foot={<SheetWaysIn />} logo={<SiteHomeLink />} />}
        </>
      }
      nav={<MarketingNav menus={menus} {...place} />}
      start={<PublicBarStart visitor={<SiteHomeLink />} />}
      tone={tone}
    />
  );
}
