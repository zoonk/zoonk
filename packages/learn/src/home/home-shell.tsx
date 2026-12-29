"use client";

import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Cover, CoverActions, CoverBody } from "../_components/cover";
import { Page } from "../_components/page";
import { RoadSkeleton } from "../_components/road";
import { PageWithAside } from "../shell/learn-shell";
import { HOME_COLUMN_CLASS, HOME_ROAD_CLASS } from "./home-layout";

function CoverSkeleton() {
  return (
    <Cover>
      <Skeleton className="-mx-(--page-gutter) h-[clamp(6.5rem,18dvh,9.5rem)] rounded-none @min-[32rem]/cover:mx-0 @min-[32rem]/cover:h-auto @min-[32rem]/cover:min-h-52 @min-[32rem]/cover:rounded-xl" />
      <CoverBody>
        <span className="flex h-6.5 items-center">
          <Skeleton className="h-4 w-48 rounded-sm" />
        </span>
        <span className="mt-1 block min-h-[2lh] pt-1.5 text-sm leading-relaxed @min-[32rem]/cover:mt-2 @min-[32rem]/cover:text-base">
          <Skeleton className="h-3 w-full max-w-72 rounded-sm" />
        </span>
        <CoverActions>
          <Skeleton className="min-h-control rounded-lg" />
        </CoverActions>
      </CoverBody>
    </Cover>
  );
}

/**
 * Learn before the learner's plan is read: its road, its stage's name and its cover, each in the
 * place it takes once it's known. What's under the button depends on the stage, so it stops there.
 * Someone without a session gets the start form instead, so nothing is drawn for them.
 */
export function HomeShell() {
  return (
    <PageWithAside aside={<div />} asideClassName="max-[72rem]:hidden" asideLabel="">
      <Page aria-hidden="true" className="signed-in:flex hidden gap-0" data-slot="home-shell">
        <RoadSkeleton className={HOME_ROAD_CLASS} />
        <div className={HOME_COLUMN_CLASS}>
          <div className="flex h-6 items-center lg:h-7" data-slot="stage-heading">
            <Skeleton className="h-4 w-40 rounded-sm" />
          </div>
          <CoverSkeleton />
        </div>
      </Page>
    </PageWithAside>
  );
}
