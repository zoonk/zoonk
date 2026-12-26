"use client";

import { getRegionName, listRegions } from "@/lib/regions";
import { ACTIVITIES } from "@zoonk/core/requirements/requirement-contract";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { CountryPicker } from "@zoonk/learn/country/country-picker";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { getCountryName } from "@zoonk/utils/countries";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { MainLanguage, Picks } from "./fact-picks";
import { FactSheet } from "./fact-sheet";
import { useWorkQuestion, useWorkWords } from "./work-words";

export type FactId = "color" | "languages" | "name" | "place" | "size" | "work";

export type SheetProps = {
  busy?: boolean;
  facts: CompanyFacts;
  onClose: () => void;
  onSave: (changed: Partial<CompanyFacts>) => void;
  /** Before it's saved, for whoever keeps it over a reload. */
  onTyping?: (changed: Partial<CompanyFacts>) => void;
};

const MAX_TEXT = 80;
const DIGITS = /\D/gu;

function NameSheet({ facts, onSave, onTyping, ...sheet }: SheetProps) {
  const t = useExtracted();
  const id = useId();
  const [name, setName] = useState(facts.name);
  const label = t("Company name");

  return (
    <FactSheet
      {...sheet}
      disabled={name.trim() === ""}
      done={t("Save")}
      onDone={() => onSave({ name: name.trim() })}
      title={label}
    >
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <Input
        autoComplete="organization"
        id={id}
        maxLength={MAX_TEXT}
        onChange={(event) => {
          setName(event.target.value);
          onTyping?.({ name: event.target.value });
        }}
        value={name}
      />
    </FactSheet>
  );
}

function PlaceSheet({ facts, onSave, onTyping, ...sheet }: SheetProps) {
  const t = useExtracted();
  const locale = useAppLocale();
  const id = useId();
  const [picking, setPicking] = useState(false);
  const [country, setCountry] = useState(facts.country);
  const [region, setRegion] = useState(facts.region ?? "");
  const [city, setCity] = useState(facts.city ?? "");
  const regions = listRegions(country);

  return (
    <FactSheet
      {...sheet}
      done={t("Save")}
      onDone={() =>
        onSave({
          city: city.trim() || null,
          country,
          region: getRegionName({ country, region }) ? region : null,
        })
      }
      title={t("Where you work")}
    >
      <Field>
        <FieldLabel>{t("Country")}</FieldLabel>
        <Button
          className="justify-start"
          onClick={() => setPicking(true)}
          size="lg"
          type="button"
          variant="outline"
        >
          {getCountryName({ country, userLanguage: locale })}
        </Button>
      </Field>
      {regions.length > 0 && (
        <Field>
          <FieldLabel htmlFor={`${id}-region`}>
            {country === "GB"
              ? t({
                  description: "Label: one of the nations of the United Kingdom.",
                  message: "Nation",
                })
              : t("State")}
          </FieldLabel>
          <NativeSelect
            id={`${id}-region`}
            onChange={(event) => {
              setRegion(event.target.value);
              onTyping?.({ region: event.target.value || null });
            }}
            value={region}
          >
            <NativeSelectOption value="">{t("Pick one")}</NativeSelectOption>
            {regions.map(({ code, name }) => (
              <NativeSelectOption key={code} value={code}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={`${id}-city`}>{t("City")}</FieldLabel>
        <Input
          autoComplete="address-level2"
          id={`${id}-city`}
          maxLength={MAX_TEXT}
          onChange={(event) => {
            setCity(event.target.value);
            onTyping?.({ city: event.target.value });
          }}
          value={city}
        />
      </Field>
      <CountryPicker
        language={locale}
        onOpenChange={setPicking}
        onPick={({ code }) => {
          setCountry(code);
          setRegion("");
          setPicking(false);
          onTyping?.({ country: code, region: null });
        }}
        open={picking}
        suggested={[]}
        title={t("Country")}
        value={country}
      />
    </FactSheet>
  );
}

function SizeSheet({ facts, onSave, onTyping, ...sheet }: SheetProps) {
  const t = useExtracted();
  const id = useId();
  const [size, setSize] = useState(String(facts.size ?? ""));
  const label = t("How many people work there?");

  return (
    <FactSheet
      {...sheet}
      disabled={Number(size) < 1}
      done={t("Save")}
      onDone={() => onSave({ size: Number(size) })}
      title={label}
    >
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <Input
        id={id}
        inputMode="numeric"
        maxLength={7}
        onChange={(event) => {
          const digits = event.target.value.replaceAll(DIGITS, "");
          setSize(digits);
          onTyping?.({ size: Number(digits) || null });
        }}
        value={size}
      />
    </FactSheet>
  );
}

function WorkSheet({ facts, onSave, onTyping, ...sheet }: SheetProps) {
  const t = useExtracted();
  const question = useWorkQuestion();
  const words = useWorkWords();
  const [work, setWork] = useState(facts.work);
  // Each country hears of falling as its own law tells it.
  const otherHeights = facts.country === "BR" ? "couldFall" : "heightsOver2Meters";

  return (
    <FactSheet
      {...sheet}
      disabled={work.length === 0}
      done={t("Save")}
      onDone={() => onSave({ work })}
      title={question}
    >
      <Picks
        labels={words}
        onChange={(picked) => {
          setWork(picked);
          onTyping?.({ work: picked });
        }}
        picked={work}
        values={ACTIVITIES.filter((activity) => activity !== otherHeights)}
      />
    </FactSheet>
  );
}

function LanguagesSheet({ facts, onSave, onTyping, ...sheet }: SheetProps) {
  const t = useExtracted();
  const [languages, setLanguages] = useState(facts.languages);

  const change = (picked: CompanyFacts["languages"]) => {
    setLanguages(picked);
    onTyping?.({ languages: picked });
  };

  return (
    <FactSheet
      {...sheet}
      disabled={languages.length === 0}
      done={t("Save")}
      onDone={() => onSave({ languages })}
      title={t("Languages your people read")}
    >
      <Picks
        labels={LOCALE_LABELS}
        onChange={change}
        picked={languages}
        values={SUPPORTED_LOCALES}
      />
      <Field>
        <MainLanguage languages={languages} onChange={change} />
      </Field>
    </FactSheet>
  );
}

function ColorSheet({ facts, onSave, onTyping, ...sheet }: SheetProps) {
  const t = useExtracted();
  const id = useId();
  const [color, setColor] = useState(facts.color ?? "#18181b");
  const label = t("Color");

  return (
    <FactSheet {...sheet} done={t("Save")} onDone={() => onSave({ color })} title={label}>
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <input
        className="border-input h-24 w-full cursor-pointer rounded-xl border bg-transparent p-2"
        id={id}
        onChange={(event) => {
          setColor(event.target.value);
          onTyping?.({ color: event.target.value });
        }}
        type="color"
        value={color}
      />
    </FactSheet>
  );
}

const SHEETS: Record<FactId, React.ComponentType<SheetProps>> = {
  color: ColorSheet,
  languages: LanguagesSheet,
  name: NameSheet,
  place: PlaceSheet,
  size: SizeSheet,
  work: WorkSheet,
};

export function EditFact({ fact, ...sheet }: SheetProps & { fact: FactId }) {
  const Sheet = SHEETS[fact];
  return <Sheet {...sheet} />;
}
