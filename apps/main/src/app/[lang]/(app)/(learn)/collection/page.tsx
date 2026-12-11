import { AuthGatePage } from "@/components/auth-gate";
import { getBuddyStatus } from "@zoonk/core/milestones/get-buddy-status";
import { listCurrentUserMilestoneWins } from "@zoonk/core/milestones/list-milestone-wins";
import { listCurrentUserMilestones } from "@zoonk/core/milestones/list-milestones";
import { getSession } from "@zoonk/core/users/get-session";
import { toLearnBuddy } from "@zoonk/learn/buddies/buddy-status-view";
import { CollectionBar } from "@zoonk/learn/collection/collection-screen";
import { CollectionSkeleton } from "@zoonk/learn/collection/collection-skeleton";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { CollectionClient } from "./collection-client";

const NO_WINS = { nextCursor: null, wins: [] };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Collection") };
}

async function CollectionContent() {
  const [status, list, wins, session] = await Promise.all([
    getBuddyStatus({}),
    listCurrentUserMilestones(),
    listCurrentUserMilestoneWins(),
    getSession(),
  ]);

  if (status.status !== "ready" || list.status !== "ready" || !session) {
    const t = await getExtracted();

    return (
      <>
        <CollectionBar />
        <AuthGatePage
          description={t("Glasses for your buddy and a medal for every challenge you win.")}
          next="/collection"
          title={t("Collection")}
        />
      </>
    );
  }

  const { milestones } = list;

  return (
    <CollectionClient
      buddy={toLearnBuddy({ buddy: status.buddy.buddy, status: status.buddy })}
      collection={{
        glasses: milestones.glasses,
        next: milestones.next,
        trophy: milestones.trophy,
        worn: milestones.worn,
      }}
      firstWins={wins.status === "ready" ? wins.page : NO_WINS}
      learner={session.user.id}
    />
  );
}

export default function CollectionPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(learn)/collection/page.tsx" />
      <Suspense fallback={<CollectionSkeleton />}>
        <CollectionContent />
      </Suspense>
    </>
  );
}
