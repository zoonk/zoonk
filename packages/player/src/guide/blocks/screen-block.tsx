import { type BlockOf } from "./guide-block";

/** What the person using a program sees, apart from its code. */
export function ScreenBlock({ block }: { block: BlockOf<"screen"> }) {
  return (
    <div
      className="bg-muted min-h-27 w-full rounded-xl px-3.5 pt-2.5 pb-3"
      data-slot="guide-screen"
    >
      {block.label && (
        <p className="text-muted-foreground mb-1 text-xs font-medium">{block.label}</p>
      )}
      <div aria-live="polite" className="flex flex-col text-base leading-7" translate="no">
        {block.lines.map((line, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A program can print one line twice; its place is its identity.
          <p className="min-h-7 wrap-break-word whitespace-pre-wrap" key={index}>
            {line}
          </p>
        ))}
      </div>
    </div>
  );
}
