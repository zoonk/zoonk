import { Link } from "@zoonk/learner-web/i18n/navigation";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteLogo } from "@zoonk/ui/components/site-logo";
import { BRAND_NAME } from "@zoonk/utils/brand";
import { type ReactNode } from "react";
import { PublicTopBarSurface } from "./public-top-bar-surface";

/** The public site's logo, in its field's ink. */
export function SiteHomeLink() {
  return (
    <Link aria-label={BRAND_NAME} className="st-logo" href="/">
      <SiteLogo />
    </Link>
  );
}

/**
 * The public site's header: the logo (or a learner's goal), the menus' words in the middle, so a
 * learner's menu swapping in at either end moves nothing, and the way in at the end. Pages that
 * never show the account menu use it directly, so its code never ships to them.
 */
export function PublicTopBar({
  actions,
  nav,
  start,
  tone,
}: {
  actions: ReactNode;
  nav?: ReactNode;
  start?: ReactNode;
  tone?: Tone;
}) {
  return (
    <PublicTopBarSurface tone={tone}>
      <div className="st-wrap st-top-row">
        <div className="flex min-w-0 items-center">{start ?? <SiteHomeLink />}</div>
        {nav}
        <div className="st-acts">{actions}</div>
      </div>
    </PublicTopBarSurface>
  );
}
