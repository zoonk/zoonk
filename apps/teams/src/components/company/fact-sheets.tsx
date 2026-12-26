"use client";

import { getRegionName, listRegions } from "@/lib/regions";
import {
  ACTIVITIES,
  type Activity,
  isWorkplace,
} from "@zoonk/core/requirements/requirement-contract";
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

export type FactId = "color" | "languages" | "name" | "place" | "work";

export type SheetProps = {
  busy?: boolean;
  facts: CompanyFacts;
  onClose: () => void;
  onSave: (changed: Partial<CompanyFacts>) => void;
  /** Before it's saved, for whoever keeps it over a reload. */
  onTyping?: (changed: Partial<CompanyFacts>) => void;
};

const MAX_TEXT = 80;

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

/** A country, and its state where it has laws of its own. */
export function PlaceFields({
  onChange,
  place: { country, region },
}: {
  onChange: (place: Pick<CompanyFacts, "country" | "region">) => void;
  place: Pick<CompanyFacts, "country" | "region">;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const id = useId();
  const [picking, setPicking] = useState(false);
  const regions = listRegions(country);

  return (
    <>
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
          <FieldLabel htmlFor={id}>
            {country === "GB"
              ? t({
                  description: "Label: one of the nations of the United Kingdom.",
                  message: "Nation",
                })
              : t("State")}
          </FieldLabel>
          <NativeSelect
            id={id}
            onChange={(event) => onChange({ country, region: event.target.value || null })}
            value={region ?? ""}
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
      <CountryPicker
        language={locale}
        onOpenChange={setPicking}
        onPick={({ code }) => {
          setPicking(false);
          onChange({ country: code, region: null });
        }}
        open={picking}
        suggested={[]}
        title={t("Country")}
        value={country}
      />
    </>
  );
}

function PlaceSheet({ facts, onSave, onTyping, ...sheet }: SheetProps) {
  const t = useExtracted();
  const id = useId();
  const [place, setPlace] = useState({ country: facts.country, region: facts.region });
  const [city, setCity] = useState(facts.city ?? "");

  return (
    <FactSheet
      {...sheet}
      done={t("Save")}
      onDone={() =>
        onSave({
          city: city.trim() || null,
          country: place.country,
          region: getRegionName(place) ? place.region : null,
        })
      }
      title={t("Where you work")}
    >
      <PlaceFields
        onChange={(changed) => {
          setPlace(changed);
          onTyping?.(changed);
        }}
        place={place}
      />
      <Field>
        <FieldLabel htmlFor={id}>{t("City")}</FieldLabel>
        <Input
          autoComplete="address-level2"
          id={id}
          maxLength={MAX_TEXT}
          onChange={(event) => {
            setCity(event.target.value);
            onTyping?.({ city: event.target.value });
          }}
          value={city}
        />
      </Field>
    </FactSheet>
  );
}

/** Where they work first, and then what they do. `shown` is the part a page has something about. */
export function WorkSheet({
  facts,
  onSave,
  onTyping,
  shown = ACTIVITIES,
  ...sheet
}: SheetProps & { shown?: readonly Activity[] }) {
  const t = useExtracted();
  const words = useWorkWords();
  const title = useWorkQuestion();
  const [work, setWork] = useState(facts.work);
  const values = ACTIVITIES.filter((one) => shown.includes(one) || facts.work.includes(one));

  const parts = [
    {
      name: t({
        description: "Over a list of places such as shops, offices and warehouses, to tick some.",
        message: "Where they work",
      }),
      values: values.filter((one) => isWorkplace(one)),
    },
    {
      name: t({
        description: "Over a list of work such as food, forklifts and cleaning, to tick some.",
        message: "What they do there",
      }),
      values: values.filter((one) => !isWorkplace(one)),
    },
  ];

  return (
    <FactSheet {...sheet} done={t("Save")} onDone={() => onSave({ work })} title={title}>
      {parts.map(
        (part) =>
          part.values.length > 0 && (
            <div className="flex flex-col gap-2" key={part.name}>
              <h3 className="text-muted-foreground text-sm">{part.name}</h3>
              <Picks
                labels={words}
                onChange={(picked) => {
                  setWork(picked);
                  onTyping?.({ work: picked });
                }}
                picked={work}
                values={part.values}
              />
            </div>
          ),
      )}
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
  work: WorkSheet,
};

export function EditFact({ fact, ...sheet }: SheetProps & { fact: FactId }) {
  const Sheet = SHEETS[fact];
  return <Sheet {...sheet} />;
}
