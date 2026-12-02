import { type StoryBeat } from "@repo/packages/learn/src/session/story/story-beats.ts";
// The story's screen when the buddy grows (Young at the Orange belt); `ceremony=belt|glasses` shows the other moments.
import { Story } from "@repo/packages/learn/src/session/story/story.tsx";
import { getBeltStartBrainPower } from "@repo/packages/utils/src/belt-level.ts";
import { type Lang } from "../story";
import { buddyStatus, tabBuddy } from "./buddy-energy";
import { Learn, NOOP } from "./shell";

const MILESTONES = {
  belt: { key: "orange", milestoneId: "belt-orange", milestoneKind: "belt" },
  glasses: { key: "star", milestoneId: "glasses-star", milestoneKind: "glasses" },
  stage: { key: "young", milestoneId: "stage-young", milestoneKind: "buddyStage" },
} as const;

export function BuddyGrew({ lang, q }: { lang: Lang; q: URLSearchParams }) {
  const ceremony = (q.get("ceremony") ?? "stage") as keyof typeof MILESTONES;
  const milestone = MILESTONES[ceremony] ?? MILESTONES.stage;
  const bp = ceremony === "glasses" ? 4340 : getBeltStartBrainPower("orange");
  const buddy = tabBuddy(buddyStatus({ bp, energy: 90, lang, studied: true }));

  const beat: StoryBeat = {
    ...milestone,
    id: `milestone:${milestone.milestoneId}`,
    kind: "milestone",
    shownAt: null,
  };

  return (
    <Learn>
      <Story
        beats={[beat]}
        exitHref="/today"
        facts={{ buddy, goalId: null, testedOut: false }}
        live
        onDone={async () => true}
        track={NOOP}
      />
    </Learn>
  );
}
