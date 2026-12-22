import { cn } from "@zoonk/ui/lib/utils";

/** The set's screen between its header and its bar. It never scrolls while both hands are busy. */
export function PlayStageFrame({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "@container-size mx-auto flex min-h-[360px] w-full max-w-4xl flex-1 flex-col gap-[clamp(0.75rem,4cqb,2rem)] px-4 py-6",
        "[--step-name:20cqb] [@media(height<32em)]:min-h-[200px] [@media(height<32em)]:py-3 [@media(height<32em)]:[--step-name:38cqb]",
        className,
      )}
      data-slot="play-stage"
      {...props}
    />
  );
}

/** A name over its drawing, or beside it where the drawing is tall. */
export function PlayStageBody({
  className,
  isBeside = false,
  ...props
}: React.ComponentProps<"div"> & { isBeside?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 items-center justify-center gap-[clamp(1rem,5cqb,3rem)]",
        isBeside ? "flex-row" : "flex-col",
        className,
      )}
      data-slot="play-stage-body"
      {...props}
    />
  );
}

/** On a phone lying on its side, the name and the strip share one half and the drawing takes the other. */
export const SHORT_STAGE_CLASS = {
  body: "[@media(height<32em)]:contents",
  drawing:
    "[@media(height<32em)]:col-start-2 [@media(height<32em)]:row-span-2 [@media(height<32em)]:row-start-1 [@media(height<32em)]:h-full [@media(height<32em)]:max-w-none",
  frame:
    "[@media(height<32em)]:grid [@media(height<32em)]:max-w-none [@media(height<32em)]:grid-cols-2 [@media(height<32em)]:grid-rows-[minmax(0,1fr)_auto]",
  name: "[@media(height<32em)]:self-center",
  strip: "[@media(height<32em)]:col-start-1 [@media(height<32em)]:row-start-2",
} as const;
