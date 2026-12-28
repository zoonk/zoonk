"use client";

import { type PageSection } from "@zoonk/core/people/profile/inputs";
import { Switch } from "@zoonk/ui/components/switch";
import { useShowRow } from "./use-show-row";

/** Whether others see one thing. It changes as it's pressed. */
export function RowSwitch({
  id,
  isShown,
  label,
  section,
}: {
  id: string;
  isShown: boolean;
  label: string;
  section: PageSection;
}) {
  const show = useShowRow({ id, section });

  return <Switch aria-label={label} checked={isShown} onCheckedChange={show} />;
}
