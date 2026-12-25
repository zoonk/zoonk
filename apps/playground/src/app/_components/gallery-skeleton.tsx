import { Skeleton } from "@zoonk/ui/components/skeleton";

export function GallerySkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <Skeleton className="h-96 w-full rounded-xl" />
      <Skeleton className="h-208 w-98 rounded-xl" />
    </div>
  );
}
