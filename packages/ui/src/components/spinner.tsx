import { cn } from "@zoonk/ui/lib/utils";
import { Loader2Icon } from "lucide-react";

/** Its name in the page's language, or `aria-hidden` when words beside it already say what's going on. */
type SpinnerName =
  | { "aria-hidden": "true"; "aria-label"?: never }
  | { "aria-hidden"?: never; "aria-label": string };

function Spinner({
  className,
  ...props
}: Omit<React.ComponentProps<"svg">, keyof SpinnerName> & SpinnerName) {
  return <Loader2Icon className={cn("size-4 animate-spin", className)} role="status" {...props} />;
}

export { Spinner };
