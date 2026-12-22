import { cn } from "@zoonk/ui/lib/utils";

/** The set's screen between its header and its bar. It never scrolls while both hands are busy. */
export function PlayStageFrame({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "@container-size mx-auto flex min-h-96 w-full max-w-4xl flex-1 flex-col gap-[clamp(0.75rem,4cqb,2rem)] px-4 py-6",
        "[@media(height<32em)]:min-h-60 [@media(height<32em)]:py-3",
        className,
      )}
      data-slot="play-stage"
      {...props}
    />
  );
}

/** A name over its drawing, or beside it where the drawing is tall or the phone lies on its side. */
export function PlayStageBody({
  className,
  isBeside = false,
  ...props
}: React.ComponentProps<"div"> & { isBeside?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 items-center justify-center gap-[clamp(1rem,5cqb,3rem)]",
        isBeside ? "flex-row" : "flex-col [@media(height<32em)]:flex-row",
        "[@media(height<32em)]:*:flex-1",
        className,
      )}
      data-slot="play-stage-body"
      {...props}
    />
  );
}
