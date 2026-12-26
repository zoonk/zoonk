"use client";

import { Tabs, TabsList, TabsTrigger } from "@zoonk/ui/components/tabs";
import { useExtracted } from "next-intl";

/** Each group of grades the school runs together, in its own order. */
export function GradeTabs({
  groups,
  onShow,
  shown,
}: {
  groups: readonly { key: string; name: string }[];
  onShow: (key: string) => void;
  shown: string;
}) {
  const t = useExtracted();

  if (groups.length < 2) {
    return null;
  }

  return (
    <Tabs onValueChange={(value) => onShow(String(value))} value={shown}>
      <TabsList aria-label={t("Grade levels")} className="flex-wrap">
        {groups.map(({ key, name }) => (
          <TabsTrigger
            className="min-h-control h-auto max-w-full py-1 text-start wrap-anywhere whitespace-normal"
            key={key}
            value={key}
          >
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
