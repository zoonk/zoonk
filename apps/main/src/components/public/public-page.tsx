import { AppBanner } from "@/components/marketing/app-download/app-banner";
import { UsageDataNotice } from "@zoonk/learner-web/components/usage-data/usage-data-notice";
import { Field, type Tone } from "@zoonk/ui/components/poster-field";
import { Skeleton } from "@zoonk/ui/components/skeleton";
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
  // The bar's last button reaches into the gutter so its words end on the column's edge; clipping
  // keeps that from scrolling the page sideways, as the app's own frame does.
  return (
    <div
      className={cn("st flex min-h-dvh flex-col overflow-x-clip", rootClassName)}
      data-slot="public-page"
    >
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
    </div>
  );
}

export function PublicPageSkeleton() {
  return (
    <div aria-hidden="true" className="st flex min-h-dvh flex-col" data-slot="public-page-skeleton">
      <AppBanner className={PUBLIC_CONTAINER_CLASS} />
      <UsageDataNotice className={PUBLIC_CONTAINER_CLASS} />
      <Field className="flex-1" tone="sky">
        <div className="st-wrap flex h-(--st-header) items-center justify-between">
          <Skeleton className="size-8 rounded-lg" />
          <Skeleton className="h-9 w-20 rounded-lg" />
        </div>

        <div className="st-wrap st-shared-plan">
          <div className="flex min-w-0 flex-col">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="mt-5 h-16 w-full" />
            <Skeleton className="mt-3 h-16 w-2/3" />
            <Skeleton className="mt-8 h-6 w-full max-w-[480px]" />
            <Skeleton className="mt-9 h-13 w-full rounded-xl sm:w-48" />
          </div>
          <Skeleton className="h-96 w-full rounded-3xl" />
        </div>
      </Field>
    </div>
  );
}
