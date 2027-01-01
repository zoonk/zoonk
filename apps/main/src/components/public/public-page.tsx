import { AppBanner } from "@/components/marketing/app-download/app-banner";
import { UsageDataNotice } from "@zoonk/learner-web/components/usage-data/usage-data-notice";
import { type Tone } from "@zoonk/ui/components/poster-field";
import { SiteFrame } from "@zoonk/ui/components/site-frame";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { PUBLIC_CONTAINER_CLASS } from "./landing-styles";
import { PublicBand } from "./public-footer";
import { PublicHeader } from "./public-header";
import { PublicStartBar } from "./public-start-bar";
import { VisitorOnly } from "./visitor-only";

export function PublicPage({
  appBanner = true,
  children,
  className,
  closing,
  hideStart,
  menus,
  ownStart,
  pathname,
  phoneStart,
  rootClassName,
  tone,
}: {
  /** Off on the page that has the stores' badges itself. */
  appBanner?: boolean;
  children: ReactNode;
  className?: string;
  /** The closing goal box on its own field (`SiteClosing`), for a page that sells. */
  closing?: ReactNode;
  hideStart?: boolean;
  menus?: boolean;
  ownStart?: boolean;
  pathname?: string;
  /**
   * A page with no start of its own still pins one at a visitor's phone's foot, from the moment
   * what it marks (`PageStartMark`) has scrolled away; the header holds it from `lg`.
   */
  phoneStart?: boolean;
  rootClassName?: string;
  /** The color of the page's first field, which the header wears until the page scrolls. */
  tone?: Tone;
}) {
  return (
    <SiteFrame className={rootClassName}>
      {appBanner && <AppBanner className={PUBLIC_CONTAINER_CLASS} />}
      <UsageDataNotice className={PUBLIC_CONTAINER_CLASS} />
      <PublicHeader
        hideStart={hideStart}
        menus={menus}
        ownStart={ownStart}
        pathname={pathname}
        tone={tone}
      />
      <main className={cn("flex-1", className)}>{children}</main>
      <PublicBand closing={closing} pathname={pathname} />

      {(ownStart || phoneStart) && !hideStart && (
        <VisitorOnly>
          <PublicStartBar />
        </VisitorOnly>
      )}
    </SiteFrame>
  );
}

/** A page while it's read: its real frame, around its first screen's own placeholder. */
export function PublicPageSkeleton({
  children,
  pathname,
  tone,
}: {
  children: ReactNode;
  pathname?: string;
  tone: Tone;
}) {
  return (
    <div data-slot="public-page-skeleton">
      <PublicPage className="flex min-h-dvh flex-col" hideStart pathname={pathname} tone={tone}>
        {children}
      </PublicPage>
    </div>
  );
}
