import { CompanyMain } from "@zoonk/learner-web/company/company-main";
import { cn } from "@zoonk/ui/lib/utils";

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
