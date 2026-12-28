import { cn } from "@zoonk/ui/lib/utils";

/** A student's initials, the size its class says. Their name is always beside it. */
export function Face({ className, initials }: { className?: string; initials: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-muted text-foreground flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-medium",
        className,
      )}
      data-slot="face"
    >
      {initials}
    </span>
  );
}
