"use client";

import { getRegionName, listRegions } from "@/lib/regions";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { ChoiceChip, ChoiceChips } from "@zoonk/learn/_components/choice-chips";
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
import { FactSheet } from "./fact-sheet";
import { useWorkQuestion, useWorkWords } from "./work-words";

export type FactId = "color" | "languages" | "name" | "place" | "size" | "work";

export type SheetProps = {
  busy?: boolean;
  facts: CompanyFacts;
  onClose: () => void;
  onSave: (changed: Partial<CompanyFacts>) => void;
};

const MAX_TEXT = 80;
const DIGITS = /\D/gu;

function NameSheet({ facts, onSave, ...sheet }: SheetProps) {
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
        onChange={(event) => setName(event.target.value)}
        value={name}
      />
    </FactSheet>
  );
}

function PlaceSheet({ facts, onSave, ...sheet }: SheetProps) {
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
            {country === "US"
              ? t("State")
              : t({
                  description: "Label: one of the nations of the United Kingdom.",
                  message: "Nation",
                })}
          </FieldLabel>
          <NativeSelect
            id={`${id}-region`}
            onChange={(event) => setRegion(event.target.value)}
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
          onChange={(event) => setCity(event.target.value)}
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
        }}
        open={picking}
        suggested={[]}
        title={t("Country")}
        value={country}
      />
    </FactSheet>
  );
}

function SizeSheet({ facts, onSave, ...sheet }: SheetProps) {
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
        onChange={(event) => setSize(event.target.value.replaceAll(DIGITS, ""))}
        value={size}
      />
    </FactSheet>
  );
}

function Picks<Value extends string>({
  labels,
  onChange,
  picked,
  values,
}: {
  labels: Readonly<Record<Value, string>>;
  onChange: (picked: Value[]) => void;
  picked: readonly Value[];
  values: readonly Value[];
}) {
  return (
    <ChoiceChips>
      {values.map((value) => (
        <ChoiceChip
          key={value}
          onPressedChange={(isOn) =>
            onChange(isOn ? [...picked, value] : picked.filter((other) => other !== value))
          }
          pressed={picked.includes(value)}
        >
          {labels[value]}
        </ChoiceChip>
      ))}
    </ChoiceChips>
  );
}

function WorkSheet({ facts, onSave, ...sheet }: SheetProps) {
  const t = useExtracted();
  const question = useWorkQuestion();
  const words = useWorkWords({ country: facts.country });
  const [work, setWork] = useState(facts.work);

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
        onChange={setWork}
        picked={work}
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The keys of a record typed by them.
        values={Object.keys(words) as (keyof typeof words)[]}
      />
    </FactSheet>
  );
}

function LanguagesSheet({ facts, onSave, ...sheet }: SheetProps) {
  const t = useExtracted();
  const [languages, setLanguages] = useState(facts.languages);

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
        onChange={setLanguages}
        picked={languages}
        values={SUPPORTED_LOCALES}
      />
      <Field>
        <MainLanguage languages={languages} onChange={setLanguages} />
      </Field>
    </FactSheet>
  );
}

/** Courses are written in the first one, so with several it's worth asking which. */
function MainLanguage({
  languages,
  onChange,
}: {
  languages: CompanyFacts["languages"];
  onChange: (languages: CompanyFacts["languages"]) => void;
}) {
  const t = useExtracted();
  const id = useId();

  if (languages.length < 2) {
    return null;
  }

  return (
    <>
      <FieldLabel htmlFor={id}>{t("Your courses are written in")}</FieldLabel>
      <NativeSelect
        id={id}
        onChange={(event) =>
          onChange(
            languages.toSorted(
              (a, b) => Number(b === event.target.value) - Number(a === event.target.value),
            ),
          )
        }
        value={languages[0]}
      >
        {languages.map((language) => (
          <NativeSelectOption key={language} value={language}>
            {LOCALE_LABELS[language]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </>
  );
}

function ColorSheet({ facts, onSave, ...sheet }: SheetProps) {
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
        onChange={(event) => setColor(event.target.value)}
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
