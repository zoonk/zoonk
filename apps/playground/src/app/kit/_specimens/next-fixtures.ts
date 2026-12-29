import stories from "@zoonk/core/fixtures/completion-stories.json";
import nextFixtures from "@zoonk/core/fixtures/goal-next.json";
import todayFixtures from "@zoonk/core/fixtures/today.json";
import { completionStorySchema } from "@zoonk/core/sessions/completion-story-contract";
import { goalMissionSchema } from "@zoonk/core/sessions/mission-contract";
import { goalNextSchema } from "@zoonk/core/stops/goal-next-contract";
import { type GoalNextStudy } from "@zoonk/learn/session/set-stops";
import { type StoryBeat, getShownBeats } from "@zoonk/learn/session/story/story-beats";

/** The states core's own tests and the native apps decode, so every platform draws the same ones. */
export function readGoalNext(name: string) {
  const fixture = Object.entries(nextFixtures).find(([key]) => key === name)?.[1];
  return fixture ? goalNextSchema.parse(fixture) : null;
}

export function readSet(name: string): GoalNextStudy | null {
  const next = readGoalNext(name);
  return next?.status === "study" ? next : null;
}

type StoryName = Exclude<keyof typeof stories, "no-story">;

export function readStory(name: StoryName): readonly StoryBeat[] {
  return getShownBeats(completionStorySchema.parse(stories[name].story).beats);
}

/** One screen of a fixture's story. */
export function readBeat<Kind extends StoryBeat["kind"]>(name: StoryName, kind: Kind) {
  const beat = readStory(name).find(
    (candidate): candidate is Extract<StoryBeat, { kind: Kind }> => candidate.kind === kind,
  );

  if (!beat) {
    throw new Error(`The ${name} story has no ${kind} screen`);
  }

  return beat;
}

export const TODAY_MISSIONS = goalMissionSchema.array().parse(todayFixtures["mid-block"].missions);

export const TODAY_WEEK = todayFixtures["mid-block"].week;
