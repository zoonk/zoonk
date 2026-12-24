"use client";

import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { useExtracted } from "next-intl";

/** What to take to class, to tick off on the way out. It's nobody's record, so nothing is saved. */
export function BringList({ bring, language }: { bring: readonly string[]; language: string }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "[verb] What a teacher takes to class.", message: "Bring" })}
      </PageSectionTitle>
      <ul className="flex flex-col" lang={language}>
        {bring.map((thing) => (
          <li key={thing}>
            <label className="flex min-h-11 items-start gap-2.5 py-2 text-sm leading-6">
              <Checkbox className="mt-1" />
              {thing}
            </label>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
