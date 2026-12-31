"use client";

import { Skeleton } from "@zoonk/ui/components/skeleton";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { hasSessionHint } from "../lib/learner/session-hint";
import { BRAND_GRID_CLASS } from "./brand-card";
import { type FollowedBrandsProps } from "./followed-brands-list";

const PENDING_ROWS = ["one", "two", "three", "four", "five", "six"];

/** Only someone with a session follows anything, so nobody else downloads it. */
const followedList = createOnDemand(() => import("./followed-brands-list"));

if (typeof document !== "undefined" && hasSessionHint()) {
  void followedList.load();
}

/** Goes under a `Suspense` with `FollowedBrandsPending`, which holds its place while its code comes. */
export function FollowedBrands(props: FollowedBrandsProps) {
  const loaded = followedList.useModule({ wait: true });
  return loaded && <loaded.FollowedBrandsList {...props} />;
}

/**
 * Holds the list back for whoever has a session until it's known what goes over it, so nothing moves
 * down under a press. Anyone else sees the list from the first paint.
 */
export function FollowedBrandsPending() {
  return (
    <div
      aria-hidden="true"
      className={cn(BRAND_GRID_CLASS, "signed-in:grid hidden")}
      data-follows-pending=""
    >
      {PENDING_ROWS.map((row) => (
        <div className="flex items-center gap-4" key={row}>
          <Skeleton className="size-12 shrink-0 rounded-[22%]" />
          <div className="flex w-full flex-col gap-2">
            <Skeleton className="h-4 w-28 rounded-sm" />
            <Skeleton className="h-3.5 w-4/5 rounded-sm" />
          </div>
        </div>
      ))}
    </div>
  );
}
