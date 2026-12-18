import { cn } from "@zoonk/ui/lib/utils";

export type DiffLine = { kind: "added" | "context" | "removed" | "result"; text: React.ReactNode };

const LINE_CLASS: Readonly<Record<DiffLine["kind"], string>> = {
  added: "bg-success/12 text-success-text",
  context: "text-muted-foreground",
  removed: "bg-destructive/12 text-destructive-text",
  result: "bg-success/12 text-success-text",
};

const LINE_SIGN: Readonly<Record<DiffLine["kind"], string>> = {
  added: "+ ",
  context: "✓ ",
  removed: "− ",
  result: "✓ ",
};

export function DiffLines({
  className,
  labels,
  lines,
}: {
  className?: string;
  labels: { added: string; removed: string };
  lines: readonly DiffLine[];
}) {
  return (
    <ul
      className={cn(
        "ring-border shrink-0 overflow-hidden rounded-lg font-mono text-xs leading-[1.7] tabular-nums ring-1 ring-inset",
        className,
      )}
      data-slot="diff-lines"
    >
      {lines.map((line, index) => (
        <li
          // The box's room is the first and last lines', so a tinted line reaches the box's edge.
          className={cn("flex px-3 py-px first:pt-1.25 last:pb-1.25", LINE_CLASS[line.kind])}
          // oxlint-disable-next-line react/no-array-index-key -- Lines are positions in the change.
          key={index}
        >
          <span
            aria-hidden="true"
            // A plain line keeps the sign's room, so every line's text starts in one column.
            className={cn("shrink-0 whitespace-pre", line.kind === "context" && "invisible")}
          >
            {LINE_SIGN[line.kind]}
          </span>
          <span className="min-w-0">
            {line.kind !== "context" && (
              <span className="sr-only">{`${labels[line.kind === "result" ? "added" : line.kind]}: `}</span>
            )}
            {line.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
