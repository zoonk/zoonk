"use client";

import { type LearnerSummaryPlaces } from "@zoonk/core/learner/summary/learner-summary-contract";
import { SidebarSection } from "@zoonk/ui/components/sidebar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { type ReactNode, Suspense } from "react";
import { PendingAccountAvatar } from "../components/account/pending-account-avatar";
import { useLearnerSite } from "../components/learn/learner-site";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { SignedInOnly } from "../components/learner/signed-in-only";
import { VisitorLook } from "../components/learner/visitor-look";
import { usePathname } from "../i18n/navigation";
import { getMenu } from "../lib/menu";
import { useListedPlaces } from "../lib/saved-lessons/saved-lessons-place";
import { CompanySection } from "./company-links";
import { LearnSidebarLink, LearnSidebarPlace } from "./learn-sidebar-links";
import { useLearnerParts } from "./learner-parts";
import { useStatsPages } from "./stats-pages";

function StudyLinksList({ places }: { places?: Partial<LearnerSummaryPlaces> }) {
  const t = useExtracted();

  return (
    <>
      <LearnSidebarLink label={t("Mistakes notebook")} menu="mistakes" />
      {(places?.mindMaps ?? true) && <LearnSidebarPlace label={t("Mind maps")} menu="mindMaps" />}
      {places?.exam && <LearnSidebarLink label={t("Mock exam")} menu="mock" />}
      {places?.exam && <LearnSidebarLink label={t("Your exam")} menu="exam" />}
      {places?.speaking && <LearnSidebarLink label={t("Speaking")} menu="speaking" />}
      {places?.lessons && <LearnSidebarLink label={t("Your lessons")} menu="lessons" />}
    </>
  );
}

function ListedStudyLinks({ places }: { places: LearnerSummaryPlaces }) {
  return <StudyLinksList places={useListedPlaces(places)} />;
}

/** The chooser links back to the exam through the sidebar even before its options arrive. */
function PendingStudyLinks() {
  const path = usePathname();

  return (
    <StudyLinksList
      places={{
        exam: path === getMenu("mock").url || path === getMenu("exam").url,
        lessons: path === getMenu("lessons").url,
        speaking: path === getMenu("speaking").url,
      }}
    />
  );
}

/** The page shown can add its own row, and a dynamic route's path is known only at request time. */
function StudyLinksView({ places }: { places?: LearnerSummaryPlaces }) {
  return (
    <Suspense fallback={<StudyLinksList places={places} />}>
      {places ? <ListedStudyLinks places={places} /> : <PendingStudyLinks />}
    </Suspense>
  );
}

/** Every number on these pages covers all of the learner's goals, so the group never changes with the goal. */
function StatsLinks({ levelIcon }: { levelIcon: ReactNode }) {
  const t = useExtracted();
  const { places } = useLearnerSite();
  const pages = useStatsPages().filter((page) => places[page.menu]);

  if (pages.length === 0) {
    return null;
  }

  return (
    <SidebarSection className="mt-auto" aria-label={t("Statistics")} label={t("Statistics")}>
      {pages.map((page) => (
        <LearnSidebarPlace
          icon={page.menu === "level" ? levelIcon : undefined}
          key={page.menu}
          label={page.label}
          menu={page.menu}
        />
      ))}
    </SidebarSection>
  );
}

function StudySectionView({
  levelIcon,
  places,
}: {
  /** In place of the page's own icon, which a learner without a level keeps. */
  levelIcon: ReactNode;
  places?: LearnerSummaryPlaces;
}) {
  const t = useExtracted();

  return (
    <>
      <SidebarSection aria-label={t("Study")} label={t("Study")}>
        <StudyLinksView places={places} />
      </SidebarSection>
      <StatsLinks levelIcon={levelIcon} />
    </>
  );
}

function PendingSections() {
  return (
    <SignedInOnly>
      <StudySectionView
        levelIcon={<Skeleton aria-hidden="true" as="span" className="size-4 shrink-0 rounded-sm" />}
      />
    </SignedInOnly>
  );
}

/** Every link here opens a learner's own page, so someone without a session gets none of them. */
function FrameStudySection() {
  const learner = useFrameLearner();
  const parts = useLearnerParts(learner);

  if (learner.status === "ready" && parts) {
    const { level, places } = learner.summary;

    return (
      <StudySectionView
        levelIcon={level && <parts.Belt className="size-4" color={level.color} />}
        places={places}
      />
    );
  }

  return learner.status === "visitor" ? null : <PendingSections />;
}

export function LearnerSections() {
  const { company } = useLearnerSite();

  if (company) {
    return <CompanySection company={company} />;
  }

  return (
    <Suspense fallback={<PendingSections />}>
      <FrameStudySection />
    </Suspense>
  );
}

/** What someone without a session can use: the catalog and the prices. */
export function VisitorSideLinks() {
  const t = useExtracted();
  const { places } = useLearnerSite();

  if (!places.courses && !places.pricing) {
    return null;
  }

  return (
    <SidebarSection aria-label={t("Menu")}>
      <LearnSidebarPlace label={t("Courses")} menu="courses" />
      <LearnSidebarPlace label={t("Pricing")} menu="pricing" />
    </SidebarSection>
  );
}

function PendingSidebarAccount({ visitor }: { visitor: React.ReactNode }) {
  return (
    <>
      <VisitorLook>{visitor}</VisitorLook>
      <SignedInOnly>
        <div aria-hidden="true" className="flex h-11 w-full items-center gap-1.5 px-1">
          <PendingAccountAvatar className="size-6" />
          <Skeleton className="sidebar-collapsed:hidden h-3 w-20 rounded-sm" />
          <Skeleton className="sidebar-collapsed:hidden ms-auto h-3 w-14 rounded-sm" />
        </div>
      </SignedInOnly>
    </>
  );
}

function FrameAccount({ visitor }: { visitor: React.ReactNode }) {
  const learner = useFrameLearner();
  const parts = useLearnerParts(learner);

  if (learner.status === "visitor") {
    return visitor;
  }

  if (learner.status !== "ready" || !parts) {
    return <PendingSidebarAccount visitor={visitor} />;
  }

  return <parts.LearnerAccountRow summary={learner.summary} />;
}

export function SidebarAccount({ visitor }: { visitor: React.ReactNode }) {
  return (
    <Suspense fallback={<PendingSidebarAccount visitor={visitor} />}>
      <FrameAccount visitor={visitor} />
    </Suspense>
  );
}
