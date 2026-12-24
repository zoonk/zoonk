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
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { GlobeIcon, MapPinIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StepBack } from "./step-back";
import { StepPage } from "./step-page";

const NONE: string[] = [];

/** The countries this browser's own languages name: a guess to tap, never an answer. */
function readBrowserCountries(): string {
  const codes = navigator.languages.flatMap((tag) => new Intl.Locale(tag).region ?? []);
  return [...new Set(codes)].slice(0, 3).join(" ");
}

export function CountryStep({
  onBack,
  onPick,
  opening,
}: {
  onBack: () => void;
  onPick: (code: string) => void;
  opening: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const [isOpen, setIsOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const guessed = useBrowserValue(readBrowserCountries, () => "");
  const codes = guessed ? guessed.split(" ") : NONE;
  const names = new Intl.DisplayNames(locale, { type: "region" });

  function pick(code: string) {
    setPicked(code);
    setIsOpen(false);
    onPick(code);
  }

  return (
    <StepPage start={<StepBack onBack={onBack} />} title={t("Which country is it in?")}>
      <ListGroup>
        {codes.map((code) => (
          <ListRowButton
            aria-busy={opening && picked === code}
            disabled={opening}
            key={code}
            onClick={() => pick(code)}
          >
            <ListRowIcon>
              <MapPinIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{names.of(code)}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        ))}
        <ListRowButton
          aria-busy={opening && picked !== null && !codes.includes(picked)}
          aria-haspopup="dialog"
          disabled={opening}
          onClick={() => setIsOpen(true)}
        >
          <ListRowIcon>
            <GlobeIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Another country")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      <CountryPicker
        language={locale}
        onOpenChange={setIsOpen}
        onPick={({ code }) => pick(code)}
        open={isOpen}
        suggested={[]}
        title={t("Country")}
        value={null}
      />
    </StepPage>
  );
}
