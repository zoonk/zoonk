"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { VERDICT_END_CLASS } from "./verdict-bar-end";

/**
 * A quiet action at the row's end, last in `VerdictBarEnd`: a small underlined word, its touch
 * target full size past its letters, `busy` while its request is out.
 */
export function VerdictBarAction(
  props: Omit<React.ComponentProps<typeof Button>, "className" | "size" | "variant">,
) {
  return (
    <Button
      className={cn(
        VERDICT_END_CLASS,
        "decoration-muted-foreground/50 hover:decoration-muted-foreground shrink text-end leading-4 underline-offset-2",
      )}
      data-slot="verdict-action"
      data-verdict-end=""
      variant="link"
      {...props}
    />
  );
}
