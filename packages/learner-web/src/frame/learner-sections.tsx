"use client";

import { type LearnerSummaryPlaces } from "@zoonk/core/learner/summary/learner-summary-contract";
import { usePageNames } from "@zoonk/learn/shell/use-page-names";
import { Belt } from "@zoonk/ui/components/belt";
import { EnergyBattery } from "@zoonk/ui/components/energy-battery";
import { SidebarSection } from "@zoonk/ui/components/sidebar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { type ReactNode, Suspense } from "react";
import { type SitePlace, useLearnerSite } from "../components/learn/learner-site";
import { usePathname } from "../i18n/navigation";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { getMenu } from "../lib/menu";
import { MENU_URLS } from "../lib/menu-urls";
import { useListedPlaces } from "../lib/saved-lessons/saved-lessons-place";
import { SidebarLink } from "./sidebar-link";
import { useStatsPages } from "./stats-pages";

const PERCENT = 100;

type StudyMenu = "exam" | "lessons" | "mistakes" | "mock" | "speaking";

function MenuIcon({ menu }: { menu: SitePlace | StudyMenu }) {
  const { icon: Icon } = getMenu(menu);
  return <Icon aria-hidden="true" />;
}

function StudyLink({ label, menu }: { label: string; menu: StudyMenu }) {
  return <SidebarLink href={MENU_URLS[menu]} icon={<MenuIcon menu={menu} />} label={label} />;
}

/** A page this site has nowhere to send someone for gets no row. */
function PlaceLink({ icon, label, menu }: { icon?: ReactNode; label: string; menu: SitePlace }) {
  const href = useLearnerSite().places[menu];

  return href ? (
    <SidebarLink href={href} icon={icon ?? <MenuIcon menu={menu} />} label={label} />
  ) : null;
}

function StudyLinksList({ places }: { places?: Partial<LearnerSummaryPlaces> }) {
  const t = useExtracted();

  return (
    <>
      <StudyLink label={t("Mistakes notebook")} menu="mistakes" />
      {(places?.mindMaps ?? true) && <PlaceLink label={t("Mind maps")} menu="mindMaps" />}
      {places?.exam && <StudyLink label={t("Mock exam")} menu="mock" />}
      {places?.exam && <StudyLink label={t("Your exam")} menu="exam" />}
      {places?.speaking && <StudyLink label={t("Speaking")} menu="speaking" />}
      {places?.lessons && <StudyLink label={t("Your lessons")} menu="lessons" />}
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
        exam: path === MENU_URLS.mock || path === MENU_URLS.exam,
        lessons: path === MENU_URLS.lessons,
        speaking: path === MENU_URLS.speaking,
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

/** What the learner's own numbers draw, in place of a page's icon. */
type StatsMarks = { energy: ReactNode; level: ReactNode };

/** Every number on these pages covers all of the learner's goals, so the group never changes with the goal. */
function StatsLinks({ marks }: { marks: Partial<Record<SitePlace, ReactNode>> }) {
  const t = useExtracted();
  const { places } = useLearnerSite();
  const pages = useStatsPages().filter((page) => places[page.menu]);

  if (pages.length === 0) {
    return null;
  }

  return (
    <SidebarSection className="mt-auto" aria-label={t("Statistics")} label={t("Statistics")}>
      {pages.map((page) => (
        <PlaceLink icon={marks[page.menu]} key={page.menu} label={page.label} menu={page.menu} />
      ))}
    </SidebarSection>
  );
}

function LearnerSectionsView({
  marks,
  places,
}: {
  marks: StatsMarks;
  places?: LearnerSummaryPlaces;
}) {
  const { practice } = usePageNames();

  return (
    <>
      <SidebarSection aria-label={practice} label={practice}>
        <StudyLinksView places={places} />
      </SidebarSection>
      <StatsLinks marks={marks} />
    </>
  );
}

/** Every link here opens a learner's own page, so someone without a session gets none of them. */
export function LearnerSections({ learner }: { learner: LearnerSummaryState }) {
  if (learner.status !== "ready") {
    const mark = <Skeleton aria-hidden="true" as="span" className="size-4 shrink-0 rounded-sm" />;
    return <LearnerSectionsView marks={{ energy: mark, level: mark }} />;
  }

  const { buddy, level, places } = learner.summary;

  const marks = {
    energy: <EnergyBattery className="w-4" share={(buddy.energy ?? 0) / PERCENT} />,
    level: level && <Belt className="size-4" color={level.color} />,
  };

  return <LearnerSectionsView marks={marks} places={places} />;
}
