"use client";

import {
  type LearnerSummary,
  type LearnerSummaryPlaces,
} from "@zoonk/core/learner/summary/learner-summary-contract";
import { BeltLevel } from "@zoonk/learn/shell/level-link";
import { Belt } from "@zoonk/ui/components/belt";
import { DropdownMenu, DropdownMenuTrigger } from "@zoonk/ui/components/dropdown-menu";
import { SIDEBAR_ACCOUNT_CLASS, SidebarSection } from "@zoonk/ui/components/sidebar";
import { SidebarTooltip } from "@zoonk/ui/components/sidebar-toggle";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import { LearnerAvatar, PendingAccountAvatar } from "../components/account/user-avatar";
import { UserDropdownMenu } from "../components/account/user-dropdown-menu";
import { useLearnerSite } from "../components/learn/learner-site";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { VisitorLook } from "../components/learner/visitor-look";
import { usePathname } from "../i18n/navigation";
import { useBeltLabel } from "../lib/belt-label";
import { getMenu } from "../lib/menu";
import { PathPart } from "./path-part";
import { useListedPlaces } from "../lib/saved-lessons/saved-lessons-place";
import { CompanySection } from "./company-links";
import { LearnSidebarLink, LearnSidebarPlace } from "./learn-sidebar-links";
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
      <LearnSidebarPlace label={t("Brands")} menu="brands" />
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
    <PathPart fallback={<StudyLinksList places={places} />}>
      {places ? <ListedStudyLinks places={places} /> : <PendingStudyLinks />}
    </PathPart>
  );
}

/** Until the learner is read (`undefined`), a placeholder: a learner without a level keeps the page's own icon. */
function getLevelIcon(level?: LearnerSummary["level"]): React.ReactNode {
  if (level === undefined) {
    return <Skeleton aria-hidden="true" as="span" className="size-4 shrink-0 rounded-sm" />;
  }

  return level ? <Belt className="size-4" color={level.color} /> : undefined;
}

/** Every number on these pages covers all of the learner's goals, so the group never changes with the goal. */
function StatsLinks({ level }: { level?: LearnerSummary["level"] }) {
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
          icon={page.menu === "level" ? getLevelIcon(level) : undefined}
          key={page.menu}
          label={page.label}
          menu={page.menu}
        />
      ))}
    </SidebarSection>
  );
}

function StudySectionView({
  level,
  places,
}: {
  level?: LearnerSummary["level"];
  places?: LearnerSummaryPlaces;
}) {
  const t = useExtracted();

  return (
    <>
      <SidebarSection aria-label={t("Study")} label={t("Study")}>
        <StudyLinksView places={places} />
      </SidebarSection>
      <StatsLinks level={level} />
    </>
  );
}

function PendingSections() {
  return (
    <div className="signed-in:contents hidden">
      <StudySectionView />
    </div>
  );
}

/** Every link here opens a learner's own page, so someone without a session gets none of them. */
function FrameStudySection() {
  const learner = useFrameLearner();

  if (learner.status === "ready") {
    return <StudySectionView level={learner.summary.level} places={learner.summary.places} />;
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
      <div
        aria-hidden="true"
        className="signed-in:flex hidden h-11 w-full items-center gap-1.5 px-1"
      >
        <PendingAccountAvatar className="size-6" />
        <Skeleton className="sidebar-collapsed:hidden h-3 w-20 rounded-sm" />
        <Skeleton className="sidebar-collapsed:hidden ms-auto h-3 w-14 rounded-sm" />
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
  const { places } = useLearnerSite();

  return (
    <DropdownMenu>
      {level && places.level ? (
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
