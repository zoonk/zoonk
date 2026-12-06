import { cn } from "@zoonk/ui/lib/utils";
// oxlint-disable-next-line no-restricted-imports -- the one piece that wraps the glyph
import { type LucideProps, SendIcon as LucideSendIcon } from "lucide-react";

/** Lucide's paper plane is drawn half a unit of its 24 below its box's middle: centered at any size. */
export function SendIcon({ className, ...props }: LucideProps) {
  return <LucideSendIcon className={cn("translate-y-[-2.0833%]", className)} {...props} />;
}
