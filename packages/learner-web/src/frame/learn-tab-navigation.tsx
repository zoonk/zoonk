"use client";

import { markAppEntry } from "@zoonk/learn/shell/app-history";
import { LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { useGoalSwitchPending } from "@zoonk/learn/shell/use-goal-switch";
import { cn } from "@zoonk/ui/lib/utils";
import { useSelectedLayoutSegments } from "next/navigation";
import { Suspense, useLayoutEffect } from "react";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { SignedInOnly } from "../components/learner/signed-in-only";
import { VisitorLook } from "../components/learner/visitor-look";
import { usePathname } from "../i18n/navigation";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { VisitorSideLinks } from "./learn-sidebar-learner";
import { useDrawnLearnerParts, useLearnerParts } from "./learner-parts";

const TAB_ROOTS = new Set<string>(["brands", "buddy", "jobs", "learn", "practice", "products"]);

const UNREAD: LearnerSummaryState = { status: "not-loaded" };

/** What the server draws for someone with a session until they're read. A visitor's stays as it came. */
function UnreadSideTabs() {
  return useDrawnLearnerParts()?.((parts) => <parts.LearnerSideTabs learner={UNREAD} />);
}

function UnreadBottomTabs() {
  return useDrawnLearnerParts()?.((parts) => <parts.LearnerBottomTabs learner={UNREAD} />);
}

/**
 * The tabs are a learner's own pages: for someone without a session each would only open a log-in
 * wall, so they get the catalog and the prices instead. Until the learner is read, the page's
 * signed-in mark picks which to draw.
 */
function SideTabs({ learner }: { learner: LearnerSummaryState }) {
  const drawParts = useLearnerParts(learner);

  if (learner.status === "visitor") {
    return <VisitorSideLinks />;
  }

  if (learner.status !== "ready" || !drawParts) {
    return (
      <>
        <VisitorLook>
          <VisitorSideLinks />
        </VisitorLook>
        <SignedInOnly>
          <Suspense>
            <UnreadSideTabs />
          </Suspense>
        </SignedInOnly>
      </>
    );
  }

  return drawParts((parts) => <parts.LearnerSideTabs learner={learner} />);
}

function FrameSideTabs() {
  return <SideTabs learner={useFrameLearner()} />;
}

export function LearnSideTabs() {
  return (
    <Suspense fallback={<SideTabs learner={UNREAD} />}>
      <FrameSideTabs />
    </Suspense>
  );
}

/** No tab bar for someone without a session: the top bar holds what they can use. */
function BottomTabs({ learner }: { learner: LearnerSummaryState }) {
  const drawParts = useLearnerParts(learner);

  if (learner.status === "visitor") {
    return null;
  }

  if (learner.status !== "ready" || !drawParts) {
    return (
      <SignedInOnly>
        <Suspense>
          <UnreadBottomTabs />
        </Suspense>
      </SignedInOnly>
    );
  }

  return drawParts((parts) => <parts.LearnerBottomTabs learner={learner} />);
}

function FrameBottomTabs() {
  return <BottomTabs learner={useFrameLearner()} />;
}

export function LearnBottomTabs() {
  return (
    <Suspense fallback={<BottomTabs learner={UNREAD} />}>
      <FrameBottomTabs />
    </Suspense>
  );
}

/** The buddy's tab is every conversation's page too, each at its own address under it. */
export function useIsTabRoot(): boolean {
  const [, first = "", ...rest] = usePathname().split("/");
  return TAB_ROOTS.has(first) && (rest.length === 0 || first === "buddy");
}

function TabRootContent({ children }: { children: React.ReactNode }) {
  return useIsTabRoot() ? children : null;
}

const OWN_BAR_FIRST_PAINT_CLASS =
  "[[data-slot=learn-shell-content]:has([data-slot=learn-shell-main]_[data-slot=page-top-bar])_&]:hidden";

/**
 * The path is read after the first paint, so the bar is drawn until then and a tab's own page never
 * moves down when it comes. Only the first paint's copy reads the page with `:has()`: before it, the
 * router keeps no other page hidden in the document.
 */
export function TabRootOnly({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className={OWN_BAR_FIRST_PAINT_CLASS}>{children}</div>}>
      <TabRootContent>{children}</TabRootContent>
    </Suspense>
  );
}

/** Sections leave as a whole; onboarding's way out skips its own screens, which would only lead back into it. */
const APP_SECTIONS = new Set(["(settings)", "(stats)", "(catalog)", "(onboarding)"]);

function MarkAppEntry() {
  const pathname = usePathname();
  const section = useSelectedLayoutSegments().find((segment) => APP_SECTIONS.has(segment));

  // In the commit that writes the page's history entry, so no tap finds the entry unmarked.
  useLayoutEffect(() => {
    markAppEntry(section);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Each page is a new history entry to mark.
  }, [pathname, section]);

  return null;
}

export function AppPageHistory() {
  return (
    <Suspense fallback={null}>
      <MarkAppEntry />
    </Suspense>
  );
}

export function LearnFrameMain({ children }: { children: React.ReactNode }) {
  const switching = useGoalSwitchPending();

  return (
    <LearnShellMain
      aria-busy={switching || undefined}
      inert={switching}
      className={cn(
        "transition-opacity duration-150 motion-reduce:transition-none",
        switching && "pointer-events-none opacity-60",
      )}
    >
      {children}
    </LearnShellMain>
  );
}
