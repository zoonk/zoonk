import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

export function PendingAccountAvatar({ className }: { className?: string }) {
  return (
    <Skeleton
      as="span"
      aria-hidden="true"
      className={cn("signed-in:flex hidden shrink-0 overflow-hidden rounded-full", className)}
    />
  );
}
