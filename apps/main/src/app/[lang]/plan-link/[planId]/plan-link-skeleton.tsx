import { HERO_CLASS } from "@/components/public/landing-styles";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * The shared plan's hero while it loads, as tall as the hero a visitor gets, so the footer drawn
 * under it stays put when the plan arrives.
 */
export function PlanLinkHeroSkeleton() {
  return (
    <div aria-hidden="true" className={cn(HERO_CLASS, "pb-24 sm:pb-32")}>
      <div className="min-w-0">
        <Skeleton className="h-6.25 w-36 rounded-md" />
        <Skeleton className="mt-3 h-9.5 w-4/5 sm:h-13" />
        <Skeleton className="mt-6 h-10 w-full max-w-xl sm:h-14" />
        <Skeleton className="mt-4 h-19.5 w-full max-w-[600px] sm:mt-5 sm:h-14" />
        <Skeleton className="mt-4 h-26 w-full max-w-[600px] sm:mt-5 sm:h-14" />
        <Skeleton className="mt-7 h-0 w-full rounded-lg sm:mt-9 sm:h-11" />
      </div>

      <Skeleton className="h-91 w-full rounded-xl sm:h-77" />
    </div>
  );
}
