import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps, type ReactNode } from "react";

/*
 * The parts of a company's page, each in its one place. The finished page, the page while it's
 * being made and its first HTML all stand on them, so what arrives lands where it was awaited.
 */

export function CompanyPage({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "bg-background text-foreground flex min-h-dvh flex-col",
        FRAME_GUTTER_CLASS,
        className,
      )}
      {...props}
    />
  );
}

/** Over a page nobody has claimed yet: who can see it, then how it becomes theirs. */
export function PrivatePageBar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "bg-foreground text-background flex min-h-14 items-center justify-between gap-4 px-(--page-gutter) py-2 text-sm font-medium lg:px-8",
        className,
      )}
      {...props}
    />
  );
}

/** The bar, the page and its foot share one pair of edges, however wide the screen is. */
const EDGES_CLASS = "mx-auto w-full max-w-6xl px-(--page-gutter) lg:px-8";

export function CompanyPageHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      className={cn(EDGES_CLASS, "flex h-16 shrink-0 items-center gap-6", className)}
      {...props}
    />
  );
}

export function CompanyPageMain({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(EDGES_CLASS, "flex flex-1 flex-col pt-5 pb-16 lg:pt-8", className)}
      {...props}
    />
  );
}

export function CompanyPageFoot({ className, ...props }: ComponentProps<"footer">) {
  return (
    <footer
      className={cn(
        EDGES_CLASS,
        "text-muted-foreground text-compact flex flex-wrap items-center gap-x-6 gap-y-3 pb-8",
        className,
      )}
      {...props}
    />
  );
}

/** A page's title, and what ends its row on a computer. */
export function CompanyPageTitle({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pb-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:pb-7">
      <h1 className="max-w-3xl min-w-0 text-xl leading-7 font-semibold tracking-tight text-balance wrap-anywhere lg:text-2xl lg:leading-8">
        {children}
      </h1>
      {end}
    </div>
  );
}

/** Lessons or courses listed together, all one size: four to a line on a computer, a list on a phone. */
export const COURSE_GRID_CLASS =
  "grid gap-5 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3 xl:grid-cols-4";

export const COURSE_CARD_CLASS = "items-center gap-4 sm:flex-col sm:items-stretch sm:gap-3";

export const COURSE_PICTURE_CLASS =
  "h-18 w-26 rounded-lg sm:aspect-3/2 sm:h-auto sm:w-full sm:rounded-xl";

const NEXT_LESSONS = ["one", "two", "three"];

/** The room of the page's lessons: the first with its picture large, then the ones listed under it. */
function CompanyPageLessonsRoom() {
  return (
    <div className="flex flex-col gap-10 lg:gap-12">
      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-10">
        <Skeleton className="aspect-3/2 w-full rounded-xl" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-6 w-4/5 rounded-sm" />
          <Skeleton className="h-3.5 w-12 rounded-sm" />
        </div>
      </div>
      <div className={COURSE_GRID_CLASS}>
        {NEXT_LESSONS.map((lesson) => (
          <div className={cn("flex", COURSE_CARD_CLASS)} key={lesson}>
            <Skeleton className={cn("shrink-0", COURSE_PICTURE_CLASS)} />
            <div className="flex w-full flex-col gap-2">
              <Skeleton className="h-4 w-4/5 rounded-sm" />
              <Skeleton className="h-3.5 w-2/5 rounded-sm" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A company's page before anything about it is known. */
export function CompanyPageRoom({ bar }: { bar?: ReactNode }) {
  return (
    <CompanyPage>
      {bar}
      <CompanyPageHeader aria-hidden="true">
        <Skeleton className="size-7 rounded-[22%]" />
      </CompanyPageHeader>
      <CompanyPageMain aria-hidden="true">
        <Skeleton className="mb-6 h-7 w-96 max-w-full rounded-md lg:mb-7 lg:h-8" />
        <CompanyPageLessonsRoom />
      </CompanyPageMain>
    </CompanyPage>
  );
}
