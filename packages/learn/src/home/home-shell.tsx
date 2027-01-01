"use client";

import { CoverShelf } from "../_components/cover";
import { CoverSkeleton } from "../_components/cover-skeleton";
import { Page } from "../_components/page";
import { RoadSkeleton } from "../_components/road";
import { PageWithAside } from "../shell/learn-shell";
import { HOME_COLUMN_CLASS, HOME_ROAD_CLASS } from "./home-layout";
import { StageHeadingSkeleton, StageRowsSkeleton } from "./home-stage";

/**
 * Learn before the learner's plan is read: its road, its stage's name and its cover, each in the
 * place it takes once it's known. On a phone what's under the button depends on the stage, so it
 * stops there; the cards beside it are as many as a stage usually has.
 * Someone without a session gets the start form instead, so nothing is drawn for them.
 */
export function HomeShell() {
  return (
    <PageWithAside aside={<div />} asideClassName="max-[72rem]:hidden" asideLabel="">
      <Page aria-hidden="true" className="signed-in:flex hidden gap-0" data-slot="home-shell">
        <RoadSkeleton className={HOME_ROAD_CLASS} />
        <div className={HOME_COLUMN_CLASS}>
          <StageHeadingSkeleton />
          <CoverShelf>
            <CoverSkeleton />
            <StageRowsSkeleton className="hidden" />
          </CoverShelf>
        </div>
      </Page>
    </PageWithAside>
  );
}
