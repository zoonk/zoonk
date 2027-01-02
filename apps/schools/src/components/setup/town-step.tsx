"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useExtracted } from "next-intl";
import { CountryRow } from "./country-row";
import { TextStep } from "./text-step";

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

  return (
    <TextStep
      autoComplete="address-level2"
      busy={opening}
      onBack={onBack}
      onNext={onNext}
      title={t("Which town is it in?")}
    >
      <ListGroup>
        <CountryRow country={country} disabled={opening} onCountry={onCountry} />
      </ListGroup>
    </TextStep>
  );
}
