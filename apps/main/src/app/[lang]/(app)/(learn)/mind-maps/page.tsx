import { NotFoundPage } from "@/components/errors/not-found-page";
import { JourneyPageBar } from "@/components/learn/journey-page-bar";
import { getAllowance } from "@zoonk/core/entitlements/get-allowance";
import { getCurrentGoal } from "@zoonk/core/goals/get-active-goal-id";
import { listGoalMindMaps } from "@zoonk/core/mind-maps/list-goal-mind-maps";
import { hasChapterMindMaps } from "@zoonk/core/mind-maps/mind-map-contract";
import { listOwnMindMaps } from "@zoonk/core/mind-maps/own-mind-maps";
import { getSession } from "@zoonk/core/users/get-session";
import {
  MEASURED_CLASS,
  PAGE_COLUMN_CLASS,
  PageTitle,
  pageMeasureClass,
} from "@zoonk/learn/_components/page";
import { toMindMapsPage } from "@zoonk/learn/mind-maps/_utils/mind-maps-page";
import { DetailHero, DetailHeroText } from "@zoonk/ui/components/detail";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNoGoal } from "../_components/learn-no-goal";
import { LearnNotFound } from "../_components/learn-not-found";
import { MindMapsClient, OwnMindMapsClient } from "./mind-maps-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Mind maps") };
}

async function MindMapsBody() {
  const [goal, session] = await Promise.all([getCurrentGoal(), getSession()]);

  if (!session) {
    const t = await getExtracted();

    return (
      <LearnNoGoal
        bar={<JourneyPageBar root title={t("Mind maps")} />}
        description={t("Each chapter's ideas on one map, to review how they connect.")}
        next="/mind-maps"
        title={t("Mind maps")}
      />
    );
  }

  const [result, allowance, own] = await Promise.all([
    goal ? listGoalMindMaps({ goalId: goal.id }) : null,
    getAllowance(),
    listOwnMindMaps(),
  ]);

  const ownMaps = own.status === "ready" ? own.mindMaps : [];

  if (!goal || !hasChapterMindMaps(goal.kind)) {
    return <OwnMindMapsClient listed maps={ownMaps} />;
  }

  if (result?.status !== "ready") {
    return (
      <NotFoundPage>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  return (
    // A switch of goal on this page starts its lists over: rows kept for one goal never show in another.
    <MindMapsClient
      key={goal.id}
      listed
      mindMaps={toMindMapsPage(result.mindMaps)}
      own={ownMaps}
      tier={allowance?.tier ?? "free"}
    />
  );
}

function MapRowSkeleton() {
  return (
    <div className="flex items-center gap-3 py-2">
      <Skeleton className="size-12 shrink-0 rounded-lg" />
      <div className="flex flex-1 flex-col gap-2">
        <Skeleton className="h-3.5 w-2/3 rounded-sm" />
        <Skeleton className="h-3 w-20 rounded-sm" />
      </div>
    </div>
  );
}

function SubtitleSkeleton() {
  return (
    <span className="flex h-6 items-center pt-1">
      <Skeleton className="h-3.5 w-32 rounded-sm" />
    </span>
  );
}

async function MindMapsSkeleton() {
  const t = await getExtracted();

  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <JourneyPageBar listed root />
      <div
        className={cn(
          PAGE_COLUMN_CLASS,
          pageMeasureClass("list"),
          MEASURED_CLASS,
          "flex flex-col gap-8",
        )}
      >
        <div className="flex flex-col gap-5">
          <DetailHero>
            <DetailHeroText>
              <PageTitle>{t("Mind maps")}</PageTitle>
              <SubtitleSkeleton />
            </DetailHeroText>
          </DetailHero>
          <div className="flex gap-1">
            <Skeleton className="h-8 w-24 rounded-md" />
            <Skeleton className="h-8 w-24 rounded-md" />
            <Skeleton className="h-8 w-20 rounded-md" />
          </div>
        </div>
        <div className="flex flex-col">
          <MapRowSkeleton />
          <MapRowSkeleton />
          <MapRowSkeleton />
        </div>
      </div>
    </div>
  );
}

export default function MindMapsPage() {
  return (
    <Suspense fallback={<MindMapsSkeleton />}>
      <MindMapsBody />
    </Suspense>
  );
}
