"use client";

import { LabeledField } from "@/components/contracts/labeled-field";
import { listTimeZones } from "@/lib/contracts/time-zones";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { getCountryChoices } from "@zoonk/utils/countries";
import { useId, useState } from "react";

export function TimeZoneField({
  country,
  suggested,
}: {
  country: string;
  suggested: string | null;
}) {
  const zones = listTimeZones(country);
  const [picked, setPicked] = useState<string | null>(null);
  const value = picked ?? suggested ?? (zones.length === 1 ? zones[0] : "");

  return (
    <LabeledField label="Time zone">
      {(id) => (
        <NativeSelect
          className="w-full"
          id={id}
          name="timeZone"
          onChange={(event) => setPicked(event.target.value)}
          required
          value={value}
        >
          <NativeSelectOption value="">Pick one</NativeSelectOption>
          {zones.map((zone) => (
            <NativeSelectOption key={zone} value={zone}>
              {zone.replaceAll("_", " ")}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )}
    </LabeledField>
  );
}

export function SchoolNameField({
  label,
  name,
  onName,
}: {
  label: string;
  name: string;
  onName: (name: string) => void;
}) {
  return (
    <LabeledField label={label}>
      {(id) => (
        <Input
          autoComplete="off"
          id={id}
          name="name"
          onChange={(event) => onName(event.target.value)}
          required
          value={name}
        />
      )}
    </LabeledField>
  );
}

/** For a school in no official list, or in a country whose list we don't have. */
export function TypedSchoolFields({
  country,
  name,
  onCountry,
  onName,
}: {
  country: string;
  name: string;
  onCountry: (country: string) => void;
  onName: (name: string) => void;
}) {
  const networkId = useId();

  return (
    <>
      <SchoolNameField label="Name" name={name} onName={onName} />
      <LabeledField label="Country">
        {(id) => (
          <NativeSelect
            className="w-full"
            id={id}
            name="place"
            onChange={(event) => onCountry(event.target.value)}
            required
            value={country}
          >
            <NativeSelectOption value="">Pick one</NativeSelectOption>
            {getCountryChoices({ userLanguage: "en" }).map((choice) => (
              <NativeSelectOption key={choice.code} value={choice.code}>
                {choice.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </LabeledField>
      <Field orientation="horizontal">
        <Checkbox id={networkId} name="isNetwork" />
        <FieldLabel htmlFor={networkId}>A town or a network, which adds its own schools</FieldLabel>
      </Field>
    </>
  );
}
