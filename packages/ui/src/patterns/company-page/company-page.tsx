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
      className={cn(
        EDGES_CLASS,
        "flex min-h-16 shrink-0 flex-wrap items-center gap-x-6 gap-y-2 py-2",
        className,
      )}
      {...props}
    />
  );
}

/** The company's mark and name. What's beside them goes under only with very large text. */
export function CompanyPageName({ children }: { children: ReactNode }) {
  return <div className="flex min-w-24 flex-1 lg:min-w-0 lg:flex-none">{children}</div>;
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

export function CompanyPageTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="company-title max-w-3xl pb-6 text-2xl leading-8 text-balance wrap-anywhere lg:pb-10 lg:text-3xl lg:leading-9">
      {children}
    </h1>
  );
}

const FIRST_LESSONS = ["one", "two", "three", "four", "five", "six"];

function CompanyPageLessonsRoom() {
  return (
    <div className="grid gap-x-12 gap-y-5 lg:grid-cols-2 lg:gap-y-6.5">
      {FIRST_LESSONS.map((lesson) => (
        <div className="flex items-center gap-3.5" key={lesson}>
          <Skeleton className="size-6 shrink-0 rounded-md" />
          <Skeleton className="h-5 w-3/5 rounded-sm" />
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
        <Skeleton className="mb-6 h-8 w-96 max-w-full rounded-md lg:mb-10 lg:h-9" />
        <CompanyPageLessonsRoom />
      </CompanyPageMain>
    </CompanyPage>
  );
}
