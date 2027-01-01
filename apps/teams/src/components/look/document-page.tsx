import { cn } from "@zoonk/ui/lib/utils";
import { type Opens, OpensBox } from "./opens";

/** Each line's length, in percent of the page. */
const LINES = [100, 86, 94, 100, 62, 92, 100, 60] as const;
const MARKED_FROM = 3;
const MARKED = 2;

/** A page of a document drawn small, with the lines it's about marked. Without a `page`, it's the document itself. */
export function DocumentPage({
  className,
  label,
  open,
  page,
}: {
  className?: string;
  /** What a press opens, for a screen reader: "Page 4 of Packing guide.pdf". */
  label?: string;
  open?: Opens;
  page?: number;
}) {
  return (
    <OpensBox
      className={cn(
        "bg-background ring-foreground/8 relative flex h-24 w-18 shrink-0 flex-col gap-1.25 rounded-md p-2.5 shadow-sm ring-1",
        className,
      )}
      open={open}
    >
      <span aria-hidden="true" className="contents">
        {LINES.map((width, index) => (
          <span
            className={cn(
              "block shrink-0 forced-color-adjust-none",
              page !== undefined && index >= MARKED_FROM && index < MARKED_FROM + MARKED
                ? "bg-warning/60 h-1.75 rounded-xs"
                : "bg-surface-3 h-0.75 rounded-full",
              page === undefined && index === 0 && "bg-muted-foreground",
            )}
            // oxlint-disable-next-line react/no-array-index-key -- The drawn lines never move.
            key={index}
            style={{ width: `${width}%` }}
          />
        ))}
        {page !== undefined && (
          <span className="text-muted-foreground absolute inset-e-1.5 bottom-1 font-mono text-[9px] leading-none">
            {page}
          </span>
        )}
      </span>
      {label && <span className="sr-only">{label}</span>}
    </OpensBox>
  );
}
