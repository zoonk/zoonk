"use client";

import { type PageSection } from "@zoonk/core/people/profile/inputs";
import { Switch } from "@zoonk/ui/components/switch";
import { type MarkedRow } from "./use-refused-rows";
import { useShowRow } from "./use-show-row";

/** Whether others see one thing. It changes as it's pressed. */
export function RowSwitch({
  id,
  isShown,
  label,
  marked,
  section,
}: {
  id: string;
  isShown: boolean;
  label: string;
  marked?: MarkedRow;
  section: PageSection;
}) {
  const show = useShowRow({ id, marked, section });

  return <Switch aria-label={label} checked={isShown} onCheckedChange={show} />;
}
