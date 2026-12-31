import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { COVER_ART_CLASS, Cover, CoverActions, CoverBody } from "./cover";

export function CoverSkeleton() {
  return (
    <Cover>
      <Skeleton className={cn("rounded-none", COVER_ART_CLASS)} />
      <CoverBody>
        <span className="flex h-6.5 items-center">
          <Skeleton className="h-4 w-48 rounded-sm" />
        </span>
        <span className="mt-1 block min-h-[2lh] pt-1.5 text-sm leading-relaxed">
          <Skeleton className="h-3 w-full max-w-72 rounded-sm" />
        </span>
        <CoverActions>
          <Skeleton className="min-h-control rounded-lg" />
        </CoverActions>
      </CoverBody>
    </Cover>
  );
}
