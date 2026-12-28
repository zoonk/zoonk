import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { type StepSchool } from "../setup/step-page";

/** The way into one school, centered as logging in is: whose it is, who's going in, and one press under them. */
export function SchoolDoor({
  actions,
  children,
  school,
  title,
}: {
  actions: React.ReactNode;
  children?: React.ReactNode;
  school: StepSchool;
  /** The school's own name, unless there's something to do first. */
  title?: string;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-(--page-gutter) py-10 [--page-gutter:--spacing(4)]">
      <div className="flex w-full max-w-[360px] flex-col items-center gap-8 text-center">
        <header className="flex flex-col items-center gap-5">
          <CompanyMark
            className="size-16"
            color={school.color}
            logo={school.crestUrl}
            name={school.name}
          />
          <h1 className="text-2xl leading-[1.1] font-semibold tracking-[-0.035em] text-balance wrap-anywhere sm:text-3xl">
            {title ?? school.name}
          </h1>
        </header>
        {children}
        <div className="flex w-full flex-col gap-2">{actions}</div>
      </div>
    </main>
  );
}
