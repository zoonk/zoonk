"use client";

import {
  type CollectionOpens,
  type MilestoneWinsPage,
} from "@zoonk/core/milestones/collection-contract";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import {
  type CollectionLinks,
  CollectionScreen,
  type CollectionView,
} from "@zoonk/learn/collection/collection-screen";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { readFromBrowser } from "@zoonk/learner-web/lib/api/read-from-browser";
import { useOpenStop } from "@zoonk/learner-web/lib/session/use-stop-taps";
import { wearBuddyGlassesAction } from "@zoonk/learner-web/settings/appearance-actions";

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
      return "/learn";
    default:
      return opens satisfies never;
  }
}

function readWins(cursor: string): Promise<MilestoneWinsPage | null> {
  return readFromBrowser(`/v1/me/milestones/wins?cursor=${encodeURIComponent(cursor)}`, () =>
    import("@zoonk/core/milestones/collection-contract").then(
      ({ milestoneWinsResponseSchema }) => milestoneWinsResponseSchema,
    ),
  );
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
