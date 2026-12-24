import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/bottom-bar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Spinner } from "@zoonk/ui/components/spinner";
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

export function CompanyPageHeader({ className, ...props }: ComponentProps<"header">) {
  return (
    <header
      className={cn(
        "flex h-16 shrink-0 items-center justify-between gap-4 px-(--page-gutter) lg:px-8",
        className,
      )}
      {...props}
    />
  );
}

export function CompanyPageMain({ className, ...props }: ComponentProps<"main">) {
  return (
    <main
      className={cn(
        "max-w-form mx-auto flex w-full flex-1 flex-col gap-10 px-(--page-gutter) pt-12 pb-10 sm:gap-14 sm:pt-20",
        className,
      )}
      {...props}
    />
  );
}

/** The page's question and the box under it. */
export function CompanyPageAsk({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-col gap-8 sm:gap-10", className)} {...props} />;
}

export function CompanyPageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-headline text-center text-balance wrap-anywhere">{children}</h1>;
}

/** The room of the box, at the size it has with nothing typed in it. */
function BoxRoom({ children }: { children?: ReactNode }) {
  return (
    <div className="border-input flex min-h-40 flex-col justify-center rounded-2xl border p-4 sm:min-h-42 sm:p-5">
      {children}
    </div>
  );
}

const ROWS = ["w-52", "w-40", "w-60"];

/** The room of what people learn to do with what the company makes. */
function RowsRoom() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-6">
      <Skeleton className="h-4 w-24 rounded-sm" />
      {ROWS.map((width) => (
        <Skeleton className={cn("h-3.5 max-w-full rounded-sm", width)} key={width} />
      ))}
    </div>
  );
}

/** One thing the page gets, with where it stands: `mark` once it's there, a spinner while it's made. */
export function CompanyPageStep({
  children,
  current = false,
  mark,
}: {
  children: ReactNode;
  current?: boolean;
  mark?: ReactNode;
}) {
  const waiting = current ? (
    <Spinner aria-hidden="true" className="size-5" />
  ) : (
    <span aria-hidden="true" className="bg-foreground/20 size-2 rounded-full" />
  );

  return (
    <li aria-current={current ? "step" : undefined} className="flex min-w-0 items-center gap-3">
      <span className="flex size-5 shrink-0 items-center justify-center">{mark ?? waiting}</span>
      <span className={cn("truncate", !current && "text-muted-foreground")}>{children}</span>
    </li>
  );
}

/** The page while it's being made: what it's made of shows in the box's place, and the words land over it. */
export function CompanyPageInProgress({
  bar,
  children,
  company,
  notice,
  title,
  ...props
}: Omit<ComponentProps<typeof CompanyPage>, "title"> & {
  /** Who can see the page. Its owner reads it with no bar. */
  bar?: ReactNode;
  /** The company's mark and name. */
  company: ReactNode;
  /** What stopped it, when something did. */
  notice?: ReactNode;
  title: ReactNode;
}) {
  return (
    <CompanyPage {...props}>
      {bar && <PrivatePageBar>{bar}</PrivatePageBar>}
      <CompanyPageHeader>{company}</CompanyPageHeader>
      <CompanyPageMain>
        <CompanyPageAsk>
          {/* Two lines, as most companies' questions take, so the box stays where it is. */}
          <div className="text-headline flex min-h-[2lh] items-end justify-center">
            <CompanyPageTitle>{title}</CompanyPageTitle>
          </div>
          <BoxRoom>
            <ol aria-live="polite" className="flex flex-col gap-4 text-base">
              {children}
            </ol>
          </BoxRoom>
        </CompanyPageAsk>
        {notice}
        <RowsRoom />
      </CompanyPageMain>
    </CompanyPage>
  );
}

/** A company's page before anything about it is known. */
export function CompanyPageRoom({ bar }: { bar?: ReactNode }) {
  return (
    <CompanyPage>
      {bar}
      <CompanyPageHeader aria-hidden="true">
        <span className="flex items-center gap-2.5">
          <Skeleton className="size-7 rounded-[22%]" />
          <Skeleton className="h-4 w-28 rounded-sm" />
        </span>
      </CompanyPageHeader>
      <CompanyPageMain aria-hidden="true">
        <CompanyPageAsk>
          <div className="text-headline flex min-h-[2lh] items-end">
            <Skeleton className="mx-auto h-lh w-4/5 rounded-lg" />
          </div>
          <BoxRoom />
        </CompanyPageAsk>
        <RowsRoom />
      </CompanyPageMain>
    </CompanyPage>
  );
}
