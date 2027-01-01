"use client";

import { formatCount } from "@/lib/format";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useState } from "react";
import { LabeledField } from "./labeled-field";

export type Place = { id: string; name: string };

export type PlaceWords = { many: string; one: string; title: string };

/** All of them, so one that joins later is in too, or the ones picked. */
export function ContractPlaces({
  coveredIds,
  onChange,
  places,
  words,
}: {
  coveredIds: readonly string[];
  onChange: (ids: string[]) => void;
  places: readonly Place[];
  words: PlaceWords;
}) {
  const [picking, setPicking] = useState(coveredIds.length > 0);

  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <LabeledField
        label={words.title}
        note={picking ? `${coveredIds.length} of ${places.length}` : null}
      >
        {(id) => (
          <NativeSelect
            className="w-full"
            id={id}
            onChange={(event) => {
              const next = event.target.value === "some";
              setPicking(next);
              onChange(next ? places.map((place) => place.id) : []);
            }}
            value={picking ? "some" : "all"}
          >
            <NativeSelectOption value="all">
              All {formatCount(places.length, words.one, words.many)}, and any that joins
            </NativeSelectOption>
            <NativeSelectOption value="some">Only some</NativeSelectOption>
          </NativeSelect>
        )}
      </LabeledField>

      {picking && (
        <ul className="grid max-h-52 gap-x-4 overflow-y-auto rounded-lg border px-3 py-1.5 sm:grid-cols-2">
          {places.map(({ id, name }) => (
            <li key={id}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                {/* None of them would be read as all of them. */}
                <Checkbox
                  checked={coveredIds.includes(id)}
                  disabled={coveredIds.length === 1 && coveredIds.includes(id)}
                  onCheckedChange={(checked) =>
                    onChange(checked ? [...coveredIds, id] : coveredIds.filter((one) => one !== id))
                  }
                />
                <span className="min-w-0 truncate">{name}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
