import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";

/** What's on its way, in the ink of the field it stands on. */
export function FieldSkeleton({ className, ...props }: ComponentProps<typeof Skeleton>) {
  return (
    <Skeleton
      as="span"
      className={cn("bg-[color-mix(in_oklch,var(--st-ink)_9%,transparent)]", className)}
      {...props}
    />
  );
}

/**
 * Lines of words on their way, by their usual widths, inside the element that will hold them: each is
 * as tall as that text's own line. The same words take `phoneLines` more on a phone.
 */
export function WordsSkeleton({
  lines,
  phoneLines,
}: {
  lines: readonly string[];
  phoneLines?: readonly string[];
}) {
  const extra = phoneLines?.length ?? 0;

  return [...(phoneLines ?? []), ...lines].map((line, index) => (
    <span className={cn("flex h-lh items-center", index < extra && "lg:hidden")} key={line}>
      <FieldSkeleton className={cn("h-[0.72em] rounded-[0.24em]", line)} />
    </span>
  ));
}
