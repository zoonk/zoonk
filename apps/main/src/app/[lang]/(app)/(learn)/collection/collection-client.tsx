"use client";

import { wearBuddyGlassesAction } from "@/app/[lang]/(app)/(settings)/settings/appearance/actions";
import { useRouter } from "@/i18n/navigation";
import { getFromBrowser } from "@/lib/api/browser-api";
import { useOpenStop } from "@/lib/session/use-stop-taps";
import {
  type CollectionOpens,
  type MilestoneWinsPage,
  milestoneWinsResponseSchema,
} from "@zoonk/core/milestones/collection-contract";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import {
  type CollectionLinks,
  CollectionScreen,
  type CollectionView,
} from "@zoonk/learn/collection/collection-screen";
import { safeAsync } from "@zoonk/utils/error";

function hrefOf(opens: Exclude<CollectionOpens, { kind: "stop" }>): string {
  switch (opens.kind) {
    case "buddy":
      return "/buddy";
    case "call":
      return `/content/units/${opens.chapterId}`;
    case "examSpeaking":
      return "/exam?section=speaking";
    case "mindMaps":
      return "/mind-maps";
    case "mistakes":
      return "/mistakes/practice";
    case "mockChooser":
      return "/mock/new";
    case "pronunciation":
      return `/pronunciation?goal=${opens.goalId}`;
    case "today":
      return "/today";
    default:
      return opens satisfies never;
  }
}

async function readWins(cursor: string): Promise<MilestoneWinsPage | null> {
  const response = await getFromBrowser(
    `/v1/me/milestones/wins?cursor=${encodeURIComponent(cursor)}`,
  );

  if (!response?.ok) {
    return null;
  }

  const { data } = await safeAsync(async () =>
    milestoneWinsResponseSchema.parse(await response.json()),
  );

  return data ?? null;
}

export function CollectionClient({
  buddy,
  collection,
  firstWins,
  learner,
}: {
  buddy: LearnBuddy;
  collection: CollectionView;
  firstWins: MilestoneWinsPage;
  /** The learner the page was drawn for, so a door tapped for someone who left does nothing. */
  learner: string;
}) {
  const router = useRouter();
  const openStop = useOpenStop(learner);
  const links: CollectionLinks = { hrefOf, openStop };

  return (
    <CollectionScreen
      actions={{
        links,
        readWins,
        wear: async (glasses) => {
          const saved = await wearBuddyGlassesAction(glasses);

          if (saved) {
            router.refresh();
          }

          return saved;
        },
      }}
      buddy={buddy}
      collection={collection}
      firstWins={firstWins}
    />
  );
}
