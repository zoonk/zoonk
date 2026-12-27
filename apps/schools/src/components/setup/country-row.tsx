"use client";

import {
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CountryPicker } from "@zoonk/learn/country/country-picker";
import { MapPinIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** The country we already know from where they are, for whoever is somewhere else today. */
export function CountryRow({
  country,
  disabled,
  onCountry,
}: {
  country: string;
  disabled: boolean;
  onCountry: (code: string) => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <ListRowButton
        aria-haspopup="dialog"
        chevron={false}
        disabled={disabled}
        onClick={() => setIsOpen(true)}
      >
        <ListRowIcon>
          <MapPinIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {new Intl.DisplayNames(locale, { type: "region" }).of(country)}
          </ListRowTitle>
        </ListRowContent>
        <PencilIcon
          aria-label={t("Another country")}
          className="text-muted-foreground size-4 shrink-0 self-center"
        />
      </ListRowButton>
      <CountryPicker
        language={locale}
        onOpenChange={setIsOpen}
        onPick={({ code }) => {
          setIsOpen(false);
          onCountry(code);
        }}
        open={isOpen}
        suggested={[]}
        title={t("Country")}
        value={country}
      />
    </>
  );
}
