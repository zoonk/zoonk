"use client";

import {
  LearnerAvatar,
  PendingAccountAvatar,
} from "@/app/[lang]/(app)/(catalog)/_components/user-avatar";
import { UserDropdownMenu } from "@/app/[lang]/(app)/(catalog)/_components/user-dropdown-menu";
import { useStatsPages } from "@/app/[lang]/(app)/(stats)/_components/stats-pages";
import { useFrameLearner } from "@/components/learner/learner-seed-provider";
import { VisitorLook } from "@/components/learner/visitor-look";
import { useBeltLabel } from "@/lib/belt-label";
import { useListedPlaces } from "@/lib/saved-lessons/saved-lessons-place";
import {
  type LearnerSummary,
  type LearnerSummaryPlaces,
} from "@zoonk/core/learner/summary/learner-summary-contract";
import { BeltLevel } from "@zoonk/learn/shell/level-link";
import { DropdownMenu, DropdownMenuTrigger } from "@zoonk/ui/components/dropdown-menu";
import {
  SIDEBAR_ACCOUNT_CLASS,
  SIDEBAR_ITEM_CLASS,
  SidebarSection,
} from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import { LearnSidebarLink } from "./learn-sidebar-links";
import { PrivateShellPlaceholder } from "./private-shell-placeholder";

function StudyLinksList({ places }: { places: LearnerSummaryPlaces }) {
  const t = useExtracted();

  return (
    <>
      <LearnSidebarLink
        count={places.readyMistakes}
        label={t("Mistakes notebook")}
        menu="mistakes"
      />
      {places.mindMaps && <LearnSidebarLink label={t("Mind maps")} menu="mindMaps" />}
      {places.exam && <LearnSidebarLink label={t("Mock exam")} menu="mock" />}
      {places.exam && <LearnSidebarLink label={t("Your exam")} menu="exam" />}
      {places.speaking && <LearnSidebarLink label={t("Speaking")} menu="speaking" />}
      {places.savedLessons && <LearnSidebarLink label={t("Saved lessons")} menu="savedLessons" />}
      {places.completedLessons && (
        <LearnSidebarLink label={t("Completed lessons")} menu="completedLessons" />
      )}
    </>
  );
}

function ListedStudyLinks({ places }: { places: LearnerSummaryPlaces }) {
  return <StudyLinksList places={useListedPlaces(places)} />;
}

/** The page shown can add its own row, and a dynamic route's path is known only at request time. */
function StudyLinksView({ places }: { places: LearnerSummaryPlaces }) {
  return (
    <Suspense fallback={<StudyLinksList places={places} />}>
      <ListedStudyLinks places={places} />
    </Suspense>
  );
}

/**
 * Every number on these pages covers all of the learner's goals, so the group never changes with the
 * goal. The collection, the buddy's glasses and the challenges won, is the learner's for every goal too.
 */
function StatsLinks() {
  const t = useExtracted();
  const pages = useStatsPages();

  return (
    <SidebarSection aria-label={t("Statistics")} label={t("Statistics")}>
      {pages.map((page) => (
        <LearnSidebarLink key={page.menu} label={page.label} menu={page.menu} />
      ))}
      <LearnSidebarLink label={t("Collection")} menu="collection" />
    </SidebarSection>
  );
}

function StudySectionView({ places }: { places: LearnerSummaryPlaces }) {
  const t = useExtracted();

  return (
    <>
      <SidebarSection aria-label={t("Study")} label={t("Study")}>
        <StudyLinksView places={places} />
      </SidebarSection>
      <StatsLinks />
    </>
  );
}

function SectionSkeleton({ label, rows }: { label: string; rows: string[] }) {
  return (
    <SidebarSection label={label}>
      {rows.map((row) => (
        <div className={cn(SIDEBAR_ITEM_CLASS, "pointer-events-none")} key={row}>
          <Skeleton className="size-4 shrink-0 rounded-sm" />
          <Skeleton className="h-3 w-24 max-w-full rounded-sm" />
        </div>
      ))}
    </SidebarSection>
  );
}

/**
 * Only the rows every learner has: how many more Study rows come isn't known yet, so Statistics,
 * which follows them, appears with them rather than moving down.
 */
function LearnerSectionsSkeleton() {
  const t = useExtracted();

  return (
    <PrivateShellPlaceholder>
      <div aria-hidden="true">
        <SectionSkeleton label={t("Study")} rows={["mistakes", "mindMaps"]} />
      </div>
    </PrivateShellPlaceholder>
  );
}

/** Every link here opens a learner's own page, so someone without a session gets none of them. */
function FrameStudySection() {
  const learner = useFrameLearner();

  if (learner.status === "ready") {
    return <StudySectionView places={learner.summary.places} />;
  }

  return learner.status === "visitor" ? null : <LearnerSectionsSkeleton />;
}

export function LearnerSections() {
  return (
    <Suspense fallback={<LearnerSectionsSkeleton />}>
      <FrameStudySection />
    </Suspense>
  );
}

/** What someone without a session can use: the catalog and the prices. */
export function VisitorSideLinks() {
  const t = useExtracted();

  return (
    <SidebarSection aria-label={t("Menu")}>
      <LearnSidebarLink label={t("Courses")} menu="courses" />
      <LearnSidebarLink label={t("Pricing")} menu="pricing" />
    </SidebarSection>
  );
}

function PendingSidebarAccount({ visitor }: { visitor: React.ReactNode }) {
  return (
    <>
      <VisitorLook>{visitor}</VisitorLook>
      <div aria-hidden="true" className="signed-in:flex hidden h-11 w-full items-center px-1">
        <PendingAccountAvatar className="size-6" />
      </div>
    </>
  );
}

/** Named by its visible words first, so voice control users press it by the name they see. */
function AccountTrigger({
  children,
  name,
  said,
}: {
  children?: React.ReactNode;
  name: string;
  said: string[];
}) {
  return (
    <SidebarTooltip label={name}>
      <DropdownMenuTrigger className={SIDEBAR_ACCOUNT_CLASS}>
        <span aria-hidden="true" className="flex size-6 shrink-0 overflow-hidden rounded-full">
          <LearnerAvatar />
        </span>
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="sr-only">{`, ${said.join(", ")}`}</span>
        {children}
      </DropdownMenuTrigger>
    </SidebarTooltip>
  );
}

function AccountTriggerWithLevel({
  level,
  name,
}: {
  level: NonNullable<LearnerSummary["level"]>;
  name: string;
}) {
  const t = useExtracted();
  const belt = useBeltLabel(level.color);
  const levelNumber = String(level.level);

  const said = [t("{belt}, level {level}", { belt, level: levelNumber }), t("User menu")];

  return (
    <AccountTrigger name={name} said={said}>
      <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs font-normal tabular-nums">
        <BeltLevel color={level.color} level={t("Level {level}", { level: levelNumber })} />
      </span>
    </AccountTrigger>
  );
}

function AccountTriggerWithoutLevel({ name }: { name: string }) {
  const t = useExtracted();
  return <AccountTrigger name={name} said={[t("User menu")]} />;
}

function AccountRow({ summary }: { summary: LearnerSummary }) {
  const t = useExtracted();
  const { account, identity, level } = summary;
  const name = identity.isAnonymous ? t("Guest") : account.name || account.email;

  return (
    <DropdownMenu>
      {level ? (
        <AccountTriggerWithLevel level={level} name={name} />
      ) : (
        <AccountTriggerWithoutLevel name={name} />
      )}

      <UserDropdownMenu align="start" includeFeedback={false} side="top" />
    </DropdownMenu>
  );
}

function FrameAccount({ visitor }: { visitor: React.ReactNode }) {
  const learner = useFrameLearner();

  if (learner.status === "visitor") {
    return visitor;
  }

  if (learner.status !== "ready") {
    return <PendingSidebarAccount visitor={visitor} />;
  }

  return <AccountRow summary={learner.summary} />;
}

export function SidebarAccount({ visitor }: { visitor: React.ReactNode }) {
  return (
    <Suspense fallback={<PendingSidebarAccount visitor={visitor} />}>
      <FrameAccount visitor={visitor} />
    </Suspense>
  );
}
