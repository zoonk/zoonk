"use client";

import { useExtracted } from "next-intl";
import { useId, useOptimistic } from "react";
import { useOptimisticSave } from "../_utils/use-optimistic-save";
import { CountryField } from "../language-variety/country-field";
import { usePlanScreen } from "./plan-context";

/** Saved on the goal, not as a plan change: lessons stay the same, so there's nothing to preview. */
export function PlanLanguage() {
  const t = useExtracted();
  const selectId = useId();
  const { country } = usePlanScreen().goal;
  const [shown, pick] = useOptimistic(country?.region ?? null);
  const { isPending: isSaving, run } = useOptimisticSave();

  if (!country) {
    return null;
  }

  const save = (region: string | null) => {
    run(
      () => pick(region),
      () => country.onSave(region),
    );
  };

  return (
    <section className="flex flex-col gap-2">
      <label className="text-sm font-medium" htmlFor={selectId}>
        {t("Country")}
      </label>

      <CountryField
        choices={country.choices}
        disabled={isSaving}
        id={selectId}
        language={country.language}
        onChange={save}
        value={shown}
      />
    </section>
  );
}
