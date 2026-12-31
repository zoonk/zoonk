"use client";

import { SidebarSection } from "@zoonk/ui/components/sidebar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import { PendingAccountAvatar } from "../components/account/pending-account-avatar";
import { useLearnerSite } from "../components/learn/learner-site";
import { useFrameLearner } from "../components/learner/learner-seed-provider";
import { SignedInOnly } from "../components/learner/signed-in-only";
import { VisitorLook } from "../components/learner/visitor-look";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { OPEN_MENU } from "../lib/open-menu";
import { CompanySection } from "./company-links";
import { useDrawnLearnerParts, useLearnerParts } from "./learner-parts";
import { SidebarLink } from "./sidebar-link";

const UNREAD: LearnerSummaryState = { status: "not-loaded" };

/** What the server draws for someone with a session until they're read. A visitor's stays as it came. */
function UnreadSections() {
  return useDrawnLearnerParts()?.((parts) => <parts.LearnerSections learner={UNREAD} />);
}

function PendingSections() {
  return (
    <SignedInOnly>
      <Suspense>
        <UnreadSections />
      </Suspense>
    </SignedInOnly>
  );
}

function FrameSections() {
  const learner = useFrameLearner();
  const drawParts = useLearnerParts(learner);

  if (learner.status === "visitor") {
    return null;
  }

  if (learner.status !== "ready" || !drawParts) {
    return <PendingSections />;
  }

  return drawParts((parts) => <parts.LearnerSections learner={learner} />);
}

/** The sidebar's second place: a company's own pages, or what a learner studies and their numbers. */
export function SidebarSections() {
  const { company } = useLearnerSite();

  if (company) {
    return <CompanySection company={company} />;
  }

  return (
    <Suspense fallback={<PendingSections />}>
      <FrameSections />
    </Suspense>
  );
}

const VISITOR_PLACES = ["courses", "pricing"] as const;

/** What someone without a session can use: the catalog and the prices. */
export function VisitorSideLinks() {
  const t = useExtracted();
  const { places } = useLearnerSite();
  const labels = { courses: t("Courses"), pricing: t("Pricing") };
  const shown = VISITOR_PLACES.filter((place) => places[place]);

  if (shown.length === 0) {
    return null;
  }

  return (
    <SidebarSection aria-label={t("Menu")}>
      {VISITOR_PLACES.map((place) => {
        const href = places[place];
        const { icon: Icon } = OPEN_MENU[place];

        return (
          href && (
            <SidebarLink
              href={href}
              icon={<Icon aria-hidden="true" />}
              key={place}
              label={labels[place]}
            />
          )
        );
      })}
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
  const drawParts = useLearnerParts(learner);

  if (learner.status === "visitor") {
    return visitor;
  }

  if (learner.status !== "ready" || !drawParts) {
    return <PendingSidebarAccount visitor={visitor} />;
  }

  return drawParts((parts) => <parts.LearnerAccountRow summary={learner.summary} />);
}

export function SidebarAccount({ visitor }: { visitor: React.ReactNode }) {
  return (
    <Suspense fallback={<PendingSidebarAccount visitor={visitor} />}>
      <FrameAccount visitor={visitor} />
    </Suspense>
  );
}
