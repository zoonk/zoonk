"use client";

import { formatCount } from "@/lib/format";
import { Checkbox } from "@zoonk/ui/components/checkbox";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { LabeledField } from "./labeled-field";

export type Place = { id: string; name: string };

/** What the places a contract covers are called: schools for a network. */
export type PlaceWords = { many: string; one: string; title: string };

/** All of them, so one that joins later is in too, or the ones picked. */
export function ContractPlaces({
  coveredIds,
  onChange,
  places,
  words,
}: {
  /** Null for all of them. */
  coveredIds: readonly string[] | null;
  onChange: (ids: string[] | null) => void;
  places: readonly Place[];
  words: PlaceWords;
}) {
  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <LabeledField
        label={words.title}
        note={coveredIds && `${coveredIds.length} of ${places.length}`}
      >
        {(id) => (
          <NativeSelect
            className="w-full"
            id={id}
            onChange={(event) =>
              onChange(event.target.value === "some" ? places.map((place) => place.id) : null)
            }
            value={coveredIds ? "some" : "all"}
          >
            <NativeSelectOption value="all">
              All {formatCount(places.length, words.one, words.many)}, and any that joins
            </NativeSelectOption>
            <NativeSelectOption value="some">Only some</NativeSelectOption>
          </NativeSelect>
        )}
      </LabeledField>

      {coveredIds && (
        <ul className="grid max-h-52 gap-x-4 overflow-y-auto rounded-lg border px-3 py-1.5 sm:grid-cols-2">
          {places.map(({ id, name }) => (
            <li key={id}>
              <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
                <Checkbox
                  checked={coveredIds.includes(id)}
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
