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

const COURSE_LINES = [
  { isDone: true, width: "w-24" },
  { isDone: true, width: "w-16" },
  { isDone: false, width: "w-20" },
  { isDone: false, width: "w-14" },
] as const;

function CoursePicture() {
  return (
    <span className="flex flex-col gap-3.5">
      {COURSE_LINES.map(({ isDone, width }) => (
        <span className="flex items-center gap-3" key={width}>
          {isDone ? (
            <CheckIcon className="text-success size-4 shrink-0" strokeWidth={3} />
          ) : (
            <span className="border-muted-foreground/50 mx-0.5 size-3 shrink-0 rounded-full border-[1.5px]" />
          )}
          <span
            className={cn(
              "block h-2 rounded-xs",
              width,
              isDone ? "bg-foreground/60" : "bg-surface-3",
            )}
          />
        </span>
      ))}
    </span>
  );
}

const PICTURES: Record<LessonKind | "course", React.ComponentType> = {
  course: CoursePicture,
  howTo: HowToPicture,
  why: WhyPicture,
};

/** `isSmall` is beside words on a phone, and as large as the others from there. */
export function KindPicture({
  isSmall = false,
  kind,
}: {
  isSmall?: boolean;
  kind: LessonKind | "course";
}) {
  const Picture = PICTURES[kind];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-muted/60 flex items-center justify-center overflow-clip rounded-lg",
        isSmall ? "h-24 w-32 shrink-0 sm:h-44 sm:w-full" : "h-44 w-full",
      )}
    >
      <span
        className={cn(
          "flex shrink-0 items-center justify-center gap-5",
          isSmall && "scale-55 sm:scale-100",
        )}
      >
        <Picture />
      </span>
    </span>
  );
}
