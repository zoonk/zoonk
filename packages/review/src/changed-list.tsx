import { cn } from "@zoonk/ui/lib/utils";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";
import { type EntryChange, listChanges } from "./list-changes";
import { ADDED_MARK, REMOVED_MARK } from "./marked-words";

/** `key` tells one entry from another; `label` is what a person reads. */
export type ListEntry = { detail?: string | null; key: string; label: string };

const MARKS: Record<EntryChange, string> = {
  added: ADDED_MARK,
  kept: "",
  moved: "",
  removed: REMOVED_MARK,
};

function EntryList({
  changes,
  entries,
  isOrdered,
  label,
  moved,
}: {
  changes: readonly EntryChange[];
  entries: readonly ListEntry[];
  isOrdered: boolean;
  label: string;
  moved: string;
}) {
  const List = isOrdered ? "ol" : "ul";

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <List
        className={cn(
          "min-h-10 flex-1 rounded-lg border py-2 pr-3 text-sm leading-6 wrap-break-word",
          isOrdered ? "list-decimal pl-8" : "list-disc pl-7",
        )}
      >
        {entries.map((entry, index) => {
          const change = changes[index] ?? "kept";

          return (
            <li key={entry.key}>
              <mark className={cn("text-foreground bg-transparent", MARKS[change])}>
                {entry.label}
              </mark>
              {entry.detail && (
                <span className="text-muted-foreground">{`${FACT_SEPARATOR}${entry.detail}`}</span>
              )}
              {change === "moved" && (
                <span className="text-muted-foreground">{`${FACT_SEPARATOR}${moved}`}</span>
              )}
            </li>
          );
        })}
      </List>
    </div>
  );
}

/** A list before and after, side by side: what joins, leaves or moves in it. */
export function ChangedList({
  after,
  before,
  isOrdered,
  words,
}: {
  after: readonly ListEntry[];
  before: readonly ListEntry[];
  isOrdered: boolean;
  words: { after: string; before: string; moved: string };
}) {
  const changes = listChanges({
    after: after.map((entry) => entry.key),
    before: before.map((entry) => entry.key),
  });

  return (
    <div className="grid gap-3 py-3 md:grid-cols-2">
      <EntryList
        changes={changes.before}
        entries={before}
        isOrdered={isOrdered}
        label={words.before}
        moved={words.moved}
      />
      <EntryList
        changes={changes.after}
        entries={after}
        isOrdered={isOrdered}
        label={words.after}
        moved={words.moved}
      />
    </div>
  );
}
