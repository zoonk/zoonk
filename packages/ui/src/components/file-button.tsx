import { cn } from "@zoonk/ui/lib/utils";
import { type VariantProps } from "class-variance-authority";
import { BusyContent, buttonVariants } from "./button";

/**
 * A button that opens the file picker: the browser's own picker is drawn its own way on every
 * system, so the input hides inside a label drawn as a `Button`, and its keyboard focus shows on it.
 */
function FileButton({
  busy = false,
  children,
  className,
  disabled,
  edge,
  size,
  variant = "outline",
  ...props
}: Omit<React.ComponentProps<"input">, "size" | "type"> &
  Pick<VariantProps<typeof buttonVariants>, "edge" | "size" | "variant"> & {
    /** What was picked is on its way, so another can't be yet. */
    busy?: boolean;
  }) {
  return (
    <label
      aria-busy={busy || undefined}
      className={cn(
        buttonVariants({ edge, size, variant }),
        "group/busy has-focus-visible:border-ring has-focus-visible:ring-ring/50 cursor-pointer has-focus-visible:ring-[3px] has-disabled:pointer-events-none not-aria-busy:has-disabled:opacity-50",
        className,
      )}
      data-slot="file-button"
    >
      <BusyContent>{children}</BusyContent>
      <input className="sr-only" disabled={disabled || busy} type="file" {...props} />
    </label>
  );
}

export { FileButton };
