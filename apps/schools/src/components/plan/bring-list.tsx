"use client";

import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { useExtracted } from "next-intl";
import { useClassSets } from "./use-class-sets";

function SetOfThings({
  language,
  set: { count, name, things },
}: {
  language: string;
  set: ReturnType<typeof useClassSets>[number];
}) {
  const t = useExtracted();

  return (
    <section aria-label={name} className="flex flex-col">
      <h3 className="text-muted-foreground flex items-baseline justify-between gap-3 text-xs">
        {name}
        {count !== null && (
          <span className="text-foreground font-mono text-sm font-medium tabular-nums">
            {t({
              description: "How many of the things under it a teacher brings.",
              message: "× {count, number}",
              values: { count },
            })}
          </span>
        )}
      </h3>
      <ul className="flex flex-col" lang={language}>
        {things.map((thing) => (
          <li key={thing}>
            <label className="flex min-h-11 items-start gap-2.5 py-2 text-sm leading-6">
              <Checkbox className="mt-1" />
              {thing}
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What to take to class, to tick off on the way out. It's nobody's record, so nothing is saved. */
export function BringList({
  language,
  plan,
  students,
}: {
  language: string;
  plan: PlanContent["plan"];
  students: number;
}) {
  const t = useExtracted();
  const sets = useClassSets({ plan, students });

  if (sets.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "[verb] What a teacher takes to class.", message: "Bring" })}
      </PageSectionTitle>
      <div className="flex flex-col gap-4">
        {sets.map((set) => (
          <SetOfThings key={set.who} language={language} set={set} />
        ))}
      </div>
    </PageSection>
  );
}
