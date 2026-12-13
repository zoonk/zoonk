import { Link } from "@/i18n/navigation";
import { BRAND_NAME } from "@/lib/brand";
import { ZoonkLogo } from "@zoonk/ui/components/zoonk-logo";
import { type ReactNode } from "react";
import { PublicTopBarSurface } from "./public-top-bar-surface";

/** Named by the brand it shows, so screen readers and voice control call it what the page calls it. */
export function PublicHomeLink() {
  return (
    <Link
      aria-label={BRAND_NAME}
      className="focus-visible:ring-ring/50 -m-2.5 flex items-center rounded-xl p-2.5 outline-none focus-visible:ring-[3px]"
      href="/"
    >
      <ZoonkLogo className="size-6" />
    </Link>
  );
}

/** The public site's logo, on the page's own paper. */
export function SiteHomeLink() {
  return (
    <Link aria-label={BRAND_NAME} className="st-logo" href="/">
      <ZoonkLogo />
      {BRAND_NAME}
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
}: {
  actions: ReactNode;
  nav?: ReactNode;
  start?: ReactNode;
}) {
  return (
    <PublicTopBarSurface>
      <div className="st-wrap st-top-row">
        <div className="flex min-w-0 items-center">{start ?? <SiteHomeLink />}</div>
        {nav}
        <div className="st-acts">{actions}</div>
      </div>
    </PublicTopBarSurface>
  );
}
