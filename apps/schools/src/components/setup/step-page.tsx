import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { PageTitle } from "@zoonk/ui/components/page-top";
import { cn } from "@zoonk/ui/lib/utils";

export type StepSchool = { color: string | null; crestUrl: string | null; name: string };

/** One question to a screen: whose school it is, the question, its answer, and one action pinned under it. */
export function StepPage({
  back,
  bar,
  children,
  school,
  start,
  title,
}: {
  back?: { href: string; label: string };
  /** The step's main action, in a `BottomBar`. */
  bar?: React.ReactNode;
  children?: React.ReactNode;
  school?: StepSchool;
  /** In place of `back`, for the question before on this same page. */
  start?: React.ReactNode;
  /** Left out where what's inside has its own. */
  title?: React.ReactNode;
}) {
  return (
    <div className={cn("bg-background flex min-h-dvh flex-col", FRAME_GUTTER_CLASS)}>
      <header className="flex min-h-16 items-center gap-2.5 px-(--page-gutter)">
        {back ? <PlaceBack {...back} /> : start}
        {school && (
          <>
            <CompanyMark
              className="size-7"
              color={school.color}
              logo={school.crestUrl}
              name={school.name}
            />
            <span className="truncate text-sm font-semibold">{school.name}</span>
          </>
        )}
      </header>
      <main className="mx-auto flex w-full max-w-155 flex-1 flex-col gap-8 px-(--page-gutter) pt-4 pb-10 lg:pt-14">
        {title && <PageTitle variant="headline">{title}</PageTitle>}
        {children}
      </main>
      {bar && <div className="px-(--page-gutter)">{bar}</div>}
    </div>
  );
}
