import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { type BlockOf, HIGHLIGHT_CLASS } from "./guide-block";

const FACT_CLASS = {
  dim: "opacity-50",
  done: "bg-viz-accent-soft",
  now: HIGHLIGHT_CLASS,
  plain: "",
  wrong: "bg-destructive/9",
} as const;

/** One case as a short record, so two cases differ where the eye can see it. */
export function FactsBlock({ block }: { block: BlockOf<"facts"> }) {
  return (
    <dl className={cn(SURFACE_CLASS, "w-full divide-y overflow-hidden")} data-slot="guide-facts">
      {block.facts.map(({ label, state, value }, index) => (
        <div
          className={cn(
            "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-4 text-lg leading-snug transition-colors",
            FACT_CLASS[state],
          )}
          data-state={state}
          // oxlint-disable-next-line react/no-array-index-key -- Two lines of a slip can read the same; a line's place is its identity.
          key={index}
        >
          <dt className={cn(state === "plain" && "text-muted-foreground")}>
            <LessonRichText text={label} />
          </dt>
          <dd className="ms-auto text-end font-semibold wrap-break-word">
            <LessonRichText text={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
