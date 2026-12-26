"use client";

import { listTimeZones } from "@/lib/contracts/time-zones";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useState } from "react";
import { LabeledField } from "./labeled-field";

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
