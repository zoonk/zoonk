import { cn } from "@zoonk/ui/lib/utils";
import { type ChangeObject, diffWordsWithSpace } from "diff";
import { MarkedWords } from "./marked-words";

export type ChangedValue = {
  /** Shown whole and marked, such as an id's name or JSON, instead of word by word. */
  isWhole?: boolean;
  isCode?: boolean;
  text: string | null;
};

/** Taking the other side's words out leaves this side's runs in pieces. */
function joinRuns(parts: readonly ChangeObject<string>[]): ChangeObject<string>[] {
  const joined: ChangeObject<string>[] = [];

  for (const part of parts) {
    const last = joined.at(-1);

    if (last && last.added === part.added && last.removed === part.removed) {
      last.value += part.value;
    } else {
      joined.push({ ...part });
    }
  }

  return joined;
}

function ValueSide({
  after,
  before,
  label,
  none,
  side,
}: {
  after: ChangedValue;
  before: ChangedValue;
  label: string;
  none: string;
  side: "after" | "before";
}) {
  const [own, other] =
    side === "after" ? (["added", "removed"] as const) : (["removed", "added"] as const);

  const value = side === "after" ? after : before;
  const isWhole = after.isWhole || before.isWhole;

  const parts = isWhole
    ? [{ [own]: value.text !== null, value: value.text ?? "" }]
    : joinRuns(
        diffWordsWithSpace(before.text ?? "", after.text ?? "").filter((part) => !part[other]),
      );

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <p
        className={cn(
          "min-h-10 flex-1 rounded-lg border px-3 py-2 text-sm leading-6 wrap-break-word whitespace-pre-wrap",
          value.isCode && "font-mono text-xs",
        )}
      >
        {value.text === null && <span className="text-muted-foreground">{none}</span>}
        {parts.map((part, index) =>
          part[own] ? (
            // oxlint-disable-next-line react/no-array-index-key -- the parts never reorder
            <MarkedWords key={index} kind={own} text={part.value} />
          ) : (
            part.value
          ),
        )}
      </p>
    </div>
  );
}

/** A value before and after, side by side, with the words only one side has marked. */
export function ChangedSides({
  after,
  before,
  words,
}: {
  after: ChangedValue;
  before: ChangedValue;
  words: { after: string; before: string; none: string };
}) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <ValueSide
        after={after}
        before={before}
        label={words.before}
        none={words.none}
        side="before"
      />
      <ValueSide after={after} before={before} label={words.after} none={words.none} side="after" />
    </div>
  );
}
