"use client";

import {
  ListGroup,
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
import { TextStep } from "./text-step";

/** The town, with the country we already know from where they are, for whoever is somewhere else today. */
export function TownStep({
  country,
  onBack,
  onCountry,
  onNext,
  opening,
}: {
  country: string;
  onBack: () => void;
  onCountry: (code: string) => void;
  onNext: (town: string) => void;
  opening: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <TextStep
      autoComplete="address-level2"
      busy={opening}
      onBack={onBack}
      onNext={onNext}
      title={t("Which town is it in?")}
    >
      <ListGroup>
        <ListRowButton
          aria-haspopup="dialog"
          chevron={false}
          disabled={opening}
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
      </ListGroup>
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
    </TextStep>
  );
}
