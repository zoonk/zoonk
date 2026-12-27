import { cn } from "@zoonk/ui/lib/utils";
import { ActivityCanvas } from "../../activities/_components/activity-canvas";

/** The panel every tool sits on, so on a drawing it says the learner touches it. */
export function DrawnFigure({
  children,
  className,
  ...props
}: React.ComponentProps<typeof ActivityCanvas>) {
  return (
    <ActivityCanvas
      className={cn("w-full [@media(height<41rem)]:py-2.5 [@media(width<23.5rem)]:px-2", className)}
      {...props}
    >
      <div data-bar-anchor="">{children}</div>
    </ActivityCanvas>
  );
}

/** A drawing that's only looked at is part of the page, like a picture in a book. */
export function DrawnPicture({
  children,
  className,
  labelId,
  ...props
}: React.ComponentProps<"figure"> & { labelId: string }) {
  return (
    <figure
      aria-labelledby={labelId}
      className={cn(
        "bg-background w-full py-2 shadow-[0_0_0.75rem_0.75rem_var(--background)] [@media(height<41rem)]:py-0",
        className,
      )}
      data-slot="drawn-picture"
      {...props}
    >
      <div data-bar-anchor="">{children}</div>
    </figure>
  );
}
