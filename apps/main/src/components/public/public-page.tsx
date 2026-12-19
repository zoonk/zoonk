import { UsageDataNotice } from "@/app/[lang]/usage-data-notice";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { HERO_CLASS, PUBLIC_CONTAINER_CLASS } from "./landing-styles";
import { PublicBand } from "./public-footer";
import { PublicHeader } from "./public-header";
import { PublicStartBar } from "./public-start-bar";
import { VisitorOnly } from "./visitor-only";

export const PUBLIC_COLUMN_CLASS = "mx-auto w-full max-w-[704px] px-4 sm:px-6";

export function PublicPage({
  children,
  className,
  closing,
  hideStart,
  menus,
  ownStart,
  pathname,
  phoneStart,
  rootClassName,
}: {
  children: ReactNode;
  className?: string;
  /** The closing goal box on the ink band (`SiteClosing`), for a page that sells. */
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
}) {
  // The bar's last button reaches into the gutter so its words end on the column's edge; clipping
  // keeps that from scrolling the page sideways, as the app's own frame does.
  return (
    <div
      className={cn("st flex min-h-dvh flex-col overflow-x-clip", rootClassName)}
      data-slot="public-page"
    >
      <UsageDataNotice className={PUBLIC_CONTAINER_CLASS} />
      <PublicHeader hideStart={hideStart} menus={menus} ownStart={ownStart} pathname={pathname} />
      <main className={cn("flex-1", className)}>{children}</main>
      <PublicBand closing={closing} pathname={pathname} />

      {(ownStart || phoneStart) && !hideStart && (
        <VisitorOnly>
          <PublicStartBar />
        </VisitorOnly>
      )}
    </div>
  );
}

export function PublicPageSkeleton() {
  return (
    <div aria-hidden="true" className="flex min-h-dvh flex-col" data-slot="public-page-skeleton">
      <UsageDataNotice className={PUBLIC_CONTAINER_CLASS} />
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:h-[72px] sm:px-8">
        <Skeleton className="h-7 w-24 rounded-lg" />
        <Skeleton className="h-11 w-20 rounded-lg lg:h-10" />
      </div>

      <PublicHeroSkeleton />
    </div>
  );
}

/** A public page's hero while its content loads, under a header that's already drawn. */
export function PublicHeroSkeleton() {
  return (
    <div aria-hidden="true" className={HERO_CLASS}>
      <div className="flex min-w-0 flex-col">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-4 h-10 w-full" />
        <Skeleton className="mt-2 h-10 w-2/3" />
        <Skeleton className="mt-6 h-5 w-full max-w-[600px]" />
        <Skeleton className="mt-2 h-5 w-4/5 max-w-[480px]" />
        <Skeleton className="mt-9 h-11 w-full rounded-lg sm:w-48" />
      </div>

      <Skeleton className="h-80 w-full rounded-xl lg:mt-3" />
    </div>
  );
}
