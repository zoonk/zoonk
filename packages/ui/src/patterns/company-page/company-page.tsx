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

export function CompanyPageTitle({ children, end }: { children: ReactNode; end?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 pb-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:pb-7">
      <h1 className="max-w-3xl min-w-0 text-2xl leading-8 font-semibold tracking-tight text-balance wrap-anywhere lg:text-3xl lg:leading-9">
        {children}
      </h1>
      {end}
    </div>
  );
}

const FIRST_LESSONS = ["one", "two", "three", "four", "five", "six"];

function CompanyPageLessonsRoom() {
  return (
    <div className="grid gap-x-12 gap-y-6 lg:grid-cols-2 lg:gap-y-7">
      {FIRST_LESSONS.map((lesson) => (
        <div className="flex items-center gap-4 lg:gap-5" key={lesson}>
          <Skeleton className="size-12 shrink-0 rounded-lg" />
          <div className="flex w-full flex-col gap-2">
            <Skeleton className="h-5 w-3/5 rounded-sm" />
            <Skeleton className="h-3.5 w-12 rounded-sm" />
          </div>
        </div>
      ))}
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
        <Skeleton className="mb-6 h-8 w-96 max-w-full rounded-md lg:mb-7 lg:h-9" />
        <CompanyPageLessonsRoom />
      </CompanyPageMain>
    </CompanyPage>
  );
}
