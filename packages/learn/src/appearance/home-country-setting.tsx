"use client";

import { MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { SelectRowButton } from "../_components/select-row";
import { useAppLocale } from "../_utils/locale";
import { type CountryName, type SuggestedCountry } from "../country/country-choice";
import { CountryPicker } from "../country/country-picker";

/** The country set now leads the suggestions, so the picker opens on its check. */
function withCurrentCountry(
  suggested: readonly SuggestedCountry[],
  value: CountryName | null,
): readonly SuggestedCountry[] {
  if (!value || suggested.some((country) => country.code === value.code)) {
    return suggested;
  }

  return [{ ...value, lessonVariety: null, tag: null }, ...suggested];
}

/**
 * Nothing rebuilds, so a pick saves at once and closes. The country starts as where the learner
 * signed in from; "Not set" shows only when that wasn't known.
 */
export function HomeCountrySetting({
  onChange,
  suggested,
  value,
}: {
  onChange: (country: CountryName) => void;
  suggested: readonly SuggestedCountry[];
  value: CountryName | null;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [open, setOpen] = useState(false);
  const title = t("Where you live");

  return (
    <>
      <SelectRowButton
        aria-expanded={open}
        aria-haspopup="dialog"
        icon={<MapPinIcon />}
        label={title}
        onClick={() => setOpen(true)}
        shown={value?.name ?? t("Not set")}
      />

      <CountryPicker
        language={locale}
        onOpenChange={setOpen}
        onPick={(country) => {
          setOpen(false);

          if (country.code !== value?.code) {
            onChange(country);
          }
        }}
        open={open}
        suggested={withCurrentCountry(suggested, value)}
        title={title}
        value={value?.code ?? null}
      />
    </>
  );
}
