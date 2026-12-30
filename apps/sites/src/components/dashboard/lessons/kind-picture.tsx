import { type LessonKind } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import "@zoonk/player/lesson/_components/product-picture.css";

const SCREEN_CLASS =
  "bg-background flex h-28 w-21 shrink-0 flex-col gap-1.5 rounded-lg border p-2.5 shadow-sm";

const LINE_CLASS = "bg-surface-3 block h-1.5 rounded-xs";

function Lines({ widths }: { widths: readonly string[] }) {
  return widths.map((width, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- Drawn once and never moved.
    <span className={cn(LINE_CLASS, width)} key={index} />
  ));
}

/** A pile of things to chase, and the same list done. */
function WhyPicture() {
  return (
    <>
      <span className={cn(SCREEN_CLASS, "-rotate-3")}>
        <Lines widths={["w-full", "w-4/5", "w-full", "w-3/5", "w-full", "w-2/3", "w-5/6"]} />
      </span>
      <span className={cn(SCREEN_CLASS, "rotate-2 gap-2.5")}>
        {["w-8", "w-10", "w-7", "w-9"].map((width) => (
          <span className="flex items-center gap-1.5" key={width}>
            <CheckIcon className="text-success size-3.5 shrink-0" strokeWidth={3} />
            <span className={cn(LINE_CLASS, width)} />
          </span>
        ))}
      </span>
    </>
  );
}

/** A button to press, and what pressing it does. */
function HowToPicture() {
  return (
    <>
      <span className={cn(SCREEN_CLASS, "justify-between")}>
        <span className="flex flex-col gap-1.5">
          <Lines widths={["w-3/5", "w-full", "w-4/5"]} />
        </span>
        <span className="relative">
          <span className="bg-foreground block h-5 rounded-sm" />
          <span className="product-ring absolute -inset-1.5 rounded-md after:hidden" />
        </span>
      </span>
      <span className={cn(SCREEN_CLASS, "items-center justify-center gap-3")}>
        <span className="bg-success/15 flex size-9 items-center justify-center rounded-full">
          <CheckIcon className="text-success size-5" strokeWidth={3} />
        </span>
        <span className={cn(LINE_CLASS, "w-3/5")} />
      </span>
    </>
  );
}

/** What each of the two kinds of lesson looks like, so nobody has to read which is which. */
export function KindPicture({ kind }: { kind: LessonKind }) {
  return (
    <span
      aria-hidden="true"
      className="bg-muted/60 flex h-44 w-full items-center justify-center gap-5 rounded-lg"
    >
      {kind === "why" ? <WhyPicture /> : <HowToPicture />}
    </span>
  );
}
