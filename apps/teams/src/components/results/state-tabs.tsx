import { getProgressPath } from "@/lib/lead-paths";
import { WORK_STATES } from "@zoonk/core/teams/results/_utils/work-state";
import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useExtracted } from "next-intl";
import { useStateNames } from "./state-mark";

/** Everybody who has a course, or whoever is at one point of it. */
export function StateTabs({
  about,
  company,
  state,
  trainingId,
}: Omit<Parameters<typeof getProgressPath>[0], "after">) {
  const t = useExtracted();
  const names = useStateNames();

  return (
    <PageTabs label={t({ id: "coworkers", message: "People" })}>
      <PageTab current={!state} href={getProgressPath({ about, company, trainingId })}>
        {t({ description: "A tab: everybody who has a course.", message: "Everyone" })}
      </PageTab>
      {WORK_STATES.filter((item) => !about || item !== "started").map((item) => (
        <PageTab
          current={item === state}
          href={getProgressPath({ about, company, state: item, trainingId })}
          key={item}
        >
          {names[item]}
        </PageTab>
      ))}
    </PageTabs>
  );
}
