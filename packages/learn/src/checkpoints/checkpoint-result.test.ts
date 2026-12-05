import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { describe, expect, it } from "vitest";
import { type StoryBeat } from "../session/story/story-beats";
import { getDuelResultBeats, getEarnedBrainPower } from "./checkpoint-result";

const DONE: StoryBeat = {
  brainPower: 10,
  correct: 5,
  id: "done:block",
  kind: "done",
  netScore: null,
  seconds: 45,
  taskKind: "checkpoint",
  total: 5,
};

const SHOWDOWN: StoryBeat = {
  answered: 5,
  badgeId: "block",
  brainPower: 510,
  correct: 5,
  id: "duel:block",
  kind: "duelOutcome",
  outcome: "won",
  passMark: 5,
  seconds: null,
};

const GLASSES: StoryBeat = {
  id: "milestone:glasses",
  key: "star",
  kind: "milestone",
  milestoneId: "glasses",
  milestoneKind: "glasses",
  shownAt: null,
};

const WON = {
  answered: 5,
  badge: true,
  brainPower: 510,
  correct: 5,
  outcome: "won",
  passMark: 5,
} as const;

const LOST = {
  ...WON,
  answered: 3,
  badge: false,
  brainPower: 2,
  correct: 1,
  outcome: "lost",
} as const;

function complete(beats?: StoryBeat[]) {
  const story: CompletionStory | undefined = beats && {
    beats,
    completionId: "0198f4a2-0000-7000-8000-000000000001",
    version: 1,
  };

  return {
    blockId: "block",
    brainPower: 10,
    ceremony: null,
    certificates: [],
    completedMissions: [],
    correct: 5,
    finishedChapter: null,
    fullMeal: { bonus: 0, paid: false },
    missions: [],
    netScore: null,
    reached: NOTHING_REACHED,
    story,
    total: 5,
  };
}

describe(getDuelResultBeats, () => {
  it("keeps a fresh Done opening and unrelated awards after the prize was paid elsewhere", () => {
    const beats: StoryBeat[] = [DONE, { id: "energy:block", kind: "energy", reached: 80 }];

    expect(
      getDuelResultBeats({ blockId: "block", completion: complete(beats), facts: WON }),
    ).toStrictEqual(beats);
  });

  it("uses the saved answer counts and earnings to reopen a win without a badge", () => {
    const facts = { ...WON, answered: 6, badge: false, brainPower: 12 };

    expect(getDuelResultBeats({ blockId: "block", completion: null, facts })).toStrictEqual([
      { ...DONE, brainPower: 12, seconds: null, total: 6 },
    ]);
  });

  it("keeps the paid win's showdown and its glasses", () => {
    const beats = [SHOWDOWN, GLASSES];

    expect(
      getDuelResultBeats({ blockId: "block", completion: complete(beats), facts: WON }),
    ).toStrictEqual(beats);

    expect(getDuelResultBeats({ blockId: "block", completion: null, facts: WON })).toStrictEqual([
      SHOWDOWN,
    ]);
  });

  it("still builds a loss showdown from a result without a supplied opening", () => {
    const showdown = {
      ...SHOWDOWN,
      answered: 3,
      badgeId: null,
      brainPower: 2,
      correct: 1,
      outcome: "lost",
    };

    expect(
      getDuelResultBeats({ blockId: "block", completion: complete(), facts: LOST }),
    ).toStrictEqual([showdown]);

    expect(
      getDuelResultBeats({ blockId: "block", completion: null, facts: { ...LOST, brainPower: 0 } }),
    ).toStrictEqual([{ ...showdown, brainPower: 0 }]);
  });
});

describe(getEarnedBrainPower, () => {
  const completion = { brainPower: 50, fullMeal: { bonus: 20, paid: true } };

  it("leaves out the missions' bonus the duel paid", () => {
    expect(getEarnedBrainPower({ completion, savedBrainPower: 30, won: true })).toBe(30);
  });

  it("shows a reopened win's saved earnings and a reopened loss's nothing", () => {
    expect(getEarnedBrainPower({ completion: null, savedBrainPower: 30, won: true })).toBe(30);
    expect(getEarnedBrainPower({ completion: null, savedBrainPower: 30, won: false })).toBe(0);
  });
});
