import { ChangedList } from "@zoonk/review/changed-list";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { isJsonObject } from "@zoonk/utils/json";
import { type FieldChange, type Names, SIDES } from "./content-fix-values";

type Entry = { detail: string | null; id: string; key: string };

/** A course's chapter is placed at a level and in an area; other collections list bare ids. */
function toEntries(value: unknown): Entry[] {
  const entries = Array.isArray(value) ? value : [];

  return entries.flatMap((entry): Entry[] => {
    if (typeof entry === "string") {
      return [{ detail: null, id: entry, key: entry }];
    }

    if (isJsonObject(entry) && typeof entry.chapterId === "string") {
      const detail = [entry.level, entry.area].filter((part) => typeof part === "string");

      return [
        { detail: detail.join(FACT_SEPARATOR), id: entry.chapterId, key: JSON.stringify(entry) },
      ];
    }

    return [];
  });
}

/** Chapters and lessons keep their order, which a fix can change; skills are a set. */
export function CollectionChange({
  field,
  isOrdered,
  names,
}: {
  field: FieldChange;
  isOrdered: boolean;
  names: Names;
}) {
  const byName = (entries: Entry[]) =>
    isOrdered
      ? entries
      : entries.toSorted((left, right) =>
          (names.get(left.id) ?? left.id).localeCompare(names.get(right.id) ?? right.id),
        );

  const toList = (value: unknown) =>
    byName(toEntries(value)).map((entry) => ({
      detail: entry.detail,
      key: entry.key,
      label: names.get(entry.id) ?? "Deleted or unknown",
    }));

  return (
    <ChangedList
      after={toList(field.after)}
      before={toList(field.before)}
      isOrdered={isOrdered}
      words={{ after: SIDES.after.label, before: SIDES.before.label, moved: "moved" }}
    />
  );
}
