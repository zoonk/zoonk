import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";

/** What students learn beside how much they do, which are never one number, and what either is picked by. */
export function ResultsBar({
  children,
  isUse,
  paths,
}: {
  /** The lists to pick from. They go under the two pages where both don't fit. */
  children?: React.ReactNode;
  isUse: boolean;
  paths: { learning: `/${string}`; use: `/${string}` };
}) {
  const t = useExtracted();

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="min-w-0 flex-[1_0_12rem]">
        <PageTabs label={t({ description: "How the whole school is doing.", message: "Results" })}>
          <PageTab current={!isUse} href={paths.learning}>
            {t({
              description:
                "[school-learning] One of two pages of a school's results: what its students know. The other is “Use”.",
              id: "schoolLearning",
              message: "Learning",
            })}
          </PageTab>
          <PageTab current={isUse} href={paths.use}>
            {t({
              description:
                "[noun] One of two pages of a school's results: how many students did some work. The other is “Learning”.",
              message: "Use",
            })}
          </PageTab>
        </PageTabs>
      </div>
      <div className="flex max-w-full min-w-0 items-center gap-2 empty:hidden">{children}</div>
    </div>
  );
}
