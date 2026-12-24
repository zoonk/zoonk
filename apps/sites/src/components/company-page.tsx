import { cn } from "@zoonk/ui/lib/utils";

/** The room under a company's header. It holds the gutter its bottom bar reaches back over. */
export function CompanyMain({
  bar,
  children,
  className,
}: {
  bar?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <main className="flex w-full flex-1 flex-col px-(--page-gutter) lg:[--page-gutter:--spacing(8)]">
      <div className={cn("mx-auto w-full flex-1 pb-10", className)}>{children}</div>
      {bar}
    </main>
  );
}

/** One of the pages in a company's menu. `list` is one column of rows, close under its title. */
export function CompanyPage({
  action,
  bar,
  children,
  line,
  list = false,
  mark,
  title,
}: {
  action?: React.ReactNode;
  bar?: React.ReactNode;
  children: React.ReactNode;
  line?: string | null;
  list?: boolean;
  mark?: React.ReactNode;
  title: string;
}) {
  return (
    <CompanyMain
      bar={bar}
      className={cn(
        "flex flex-col pt-4 lg:pt-8",
        list ? "max-w-form gap-6 lg:gap-8" : "max-w-272 gap-12 lg:gap-16",
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            {mark}
            <h1 className="text-headline min-w-0 wrap-anywhere">{title}</h1>
          </div>
          {action}
        </div>
        {line && <p className="text-muted-foreground text-lg lg:text-xl">{line}</p>}
      </div>
      {children}
    </CompanyMain>
  );
}
