import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";

/** What students learn beside how much they do, which are never one number. */
export function ResultsTabs({
  isUse,
  paths,
}: {
  isUse: boolean;
  paths: { learning: `/${string}`; use: `/${string}` };
}) {
  const t = useExtracted();

  return (
    <PageTabs label={t({ description: "How the whole school is doing.", message: "Results" })}>
      <PageTab current={!isUse} href={paths.learning}>
        {t({
          description:
            "[noun] One of two pages of a school's results: what its students know. The other is “Use”.",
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
  );
}
