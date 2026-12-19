import { HERO_CLASS } from "@/components/public/landing-styles";
import { getStartControlClassName } from "@/components/public/public-start";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { PlanLinkStartBar } from "./plan-link-start-bar";

/**
 * The shared plan's hero while it loads, as tall as the hero a visitor gets, so the footer drawn
 * under it stays put when the plan arrives; a signed-in learner gets no line about starting without
 * an account. The start control is held in its place and at its size, its words unseen: on a phone
 * in the bar at the bottom, on a computer under the text, as wide as the visitor's link or the
 * signed-in learner's button.
 */
export async function PlanLinkHeroSkeleton() {
  const t = await getExtracted();

  return (
    <div aria-hidden="true" className={cn(HERO_CLASS, "pb-24 sm:pb-32")}>
      <div className="min-w-0">
        <Skeleton className="h-6.25 w-36 rounded-md" />
        <Skeleton className="mt-3 h-9.5 w-4/5 sm:h-13" />
        <Skeleton className="mt-6 h-10 w-full max-w-xl sm:h-14" />
        <Skeleton className="mt-4 h-19.5 w-full max-w-[600px] sm:mt-5 sm:h-14" />
        <Skeleton className="signed-in:hidden mt-4 h-26 w-full max-w-[600px] sm:mt-5 sm:h-14" />
        <div className="mt-7 flex flex-col sm:mt-9 sm:flex-row sm:items-center">
          <PlanLinkStartBar>
            <Skeleton
              className={cn(
                getStartControlClassName(),
                "bg-muted pointer-events-none border-transparent text-transparent",
                "signed-in:w-full sm:signed-in:max-w-sm",
              )}
            >
              {t({
                description:
                  "Button under a study plan someone else shared: the reader gets a plan of their own for the same goal.",
                message: "Start my own plan",
              })}
            </Skeleton>
          </PlanLinkStartBar>
        </div>
      </div>

      <Skeleton className="h-91 w-full rounded-xl sm:h-77" />
    </div>
  );
}
