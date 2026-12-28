"use client";

import { type PageSection } from "@zoonk/core/people/profile/inputs";
import { useExtracted } from "next-intl";
import { SwitchRow } from "./switch-row";
import { useShowRow } from "./use-show-row";

/** Whether people see the thing a sheet is about. It saves by itself, so the sheet can close meanwhile. */
export function ShownRow({
  id,
  isShown,
  section,
  typed,
}: {
  id: string;
  isShown: boolean;
  section: PageSection;
  typed: readonly (string | null)[];
}) {
  const t = useExtracted();
  const show = useShowRow({ id, section, typed });

  return (
    <SwitchRow
      isOn={isShown}
      label={t({
        description: "A switch: whether others see this on somebody's page.",
        message: "On your page",
      })}
      onChange={show}
    />
  );
}
