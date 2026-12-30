"use client";

import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useLearnRoutes } from "../learn-context";
import { LearnPageBar } from "../shell/learn-bar";

/** The bar before the goal is read: the way back, and room for the goal's name and its actions. */
export function StagesBarSkeleton() {
  const routes = useLearnRoutes();

  return (
    <LearnPageBar
      back={{ href: routes.learn }}
      heading={<Skeleton className="h-4 w-36 max-w-full rounded-md" />}
    >
      <Skeleton className="h-9 w-24 rounded-lg max-md:hidden" />
      <Skeleton className="size-9 rounded-lg" />
    </LearnPageBar>
  );
}
