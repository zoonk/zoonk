import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { type Mission } from "@zoonk/core/sessions/missions";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { describe, expect, it } from "vitest";
import {
  type LegacyResult,
  type StoryBeat,
  getBeatSound,
  getBlockStoryBeats,
  getLessonStoryBeats,
  getStoryBeats,
} from "./story-beats";

const MILESTONE_ID = "0198f4a2-0000-7000-8000-000000000001";
const CHAPTER_ID = "0198f4a2-0000-7000-8000-000000000002";
const COMPLETION_ID = "0198f4a2-0000-7000-8000-000000000003";

const CERTIFICATE: LegacyResult["certificates"][number] = {
  canDo: [],
  category: "science",
  code: "ABCDEFGHIJ",
  completedOn: "2026-12-01",
  courseId: "0198f4a2-0000-7000-8000-000000000004",
  courseLevel: "beginner",
  kind: "course",
  language: "en",
  lessonsStudied: 42,
  lessonsTestedOut: 3,
  level: null,
  locked: false,
  minutes: 380,
  recipientName: "Ana Souza",
  shownAt: null,
  targetLanguage: null,
  title: "Chemistry: the basics",
  topics: ["Atoms"],
};

function legacy(fields: Partial<LegacyResult> = {}): LegacyResult {
  return {
    brainPower: 12,
    ceremony: null,
    certificates: [],
    correct: 8,
    finishedChapter: null,
    id: "block",
    missions: null,
    netScore: null,
    reached: NOTHING_REACHED,
    seconds: 360,
    taskKind: "learn",
    total: 10,
    ...fields,
  };
}

function mission(kind: Mission["kind"], status: Mission["status"]): Mission {
  return { done: status === "done" ? 1 : 0, kind, status, total: 1 };
}

function story(beats: StoryBeat[]): CompletionStory {
  return { beats, completionId: COMPLETION_ID, version: 1 };
}

function kinds(beats: readonly StoryBeat[]) {
  return beats.map((beat) => beat.kind);
}

const DONE: StoryBeat = {
  brainPower: 12,
  correct: 8,
  id: "done",
  kind: "done",
  netScore: null,
  seconds: 360,
  taskKind: "learn",
  total: 10,
};

const BELT: StoryBeat = {
  id: "milestone",
  key: "orange",
  kind: "milestone",
  milestoneId: MILESTONE_ID,
  milestoneKind: "belt",
  shownAt: null,
};

describe(getStoryBeats, () => {
  it("tells core's story as sent, whatever the older fields say", () => {
    const beats: StoryBeat[] = [DONE, { id: "energy", kind: "energy", reached: 80 }];

    expect(
      getStoryBeats({
        legacy: legacy({ reached: { energy: 60, level: { color: "yellow", level: 3 } } }),
        story: story(beats),
      }),
    ).toStrictEqual(beats);
  });

  it("is one screen for a task that earned nothing else", () => {
    expect(kinds(getStoryBeats({ legacy: legacy(), story: undefined }))).toStrictEqual(["done"]);
  });

  it("reads an older response's fields as the same story, in the story's order", () => {
    const beats = getStoryBeats({
      legacy: legacy({
        ceremony: { id: MILESTONE_ID, key: "pixel", kind: "glasses", shownAt: null },
        certificates: [CERTIFICATE],
        finishedChapter: { chapterId: CHAPTER_ID, title: "Atoms" },
        missions: {
          completed: ["somethingNew"],
          fullMeal: { bonus: 20, paid: false },
          missions: [mission("somethingNew", "done"), mission("review", "todo")],
        },
        reached: { energy: 80, level: { color: "yellow", level: 3 } },
      }),
      story: undefined,
    });

    expect(kinds(beats)).toStrictEqual([
      "done",
      "level",
      "energy",
      "missions",
      "milestone",
      "certificate",
      "chapter",
    ]);
  });

  it("gives missions no screen when this task finished none", () => {
    const beats = getStoryBeats({
      legacy: legacy({
        missions: {
          completed: [],
          fullMeal: { bonus: 20, paid: false },
          missions: [mission("review", "todo")],
        },
      }),
      story: undefined,
    });

    expect(kinds(beats)).toStrictEqual(["done"]);
  });

  it("skips a ceremony of a kind the story has no screen for", () => {
    const beats = getStoryBeats({
      legacy: legacy({
        ceremony: { id: MILESTONE_ID, key: "first", kind: "certificate", shownAt: null },
      }),
      story: undefined,
    });

    expect(kinds(beats)).toStrictEqual(["done"]);
  });

  it("lets a new belt's screen say its first level, so that level gets no screen", () => {
    const level: StoryBeat = {
      brainPower: 7500,
      color: "orange",
      id: "level",
      kind: "level",
      level: 1,
    };

    expect(
      kinds(getStoryBeats({ legacy: legacy(), story: story([DONE, level, BELT]) })),
    ).toStrictEqual(["done", "milestone"]);
  });

  it("keeps a level reached in a belt the learner already wears", () => {
    const level: StoryBeat = {
      brainPower: 1240,
      color: "yellow",
      id: "level",
      kind: "level",
      level: 3,
    };

    expect(
      kinds(getStoryBeats({ legacy: legacy(), story: story([DONE, level, BELT]) })),
    ).toStrictEqual(["done", "level", "milestone"]);
  });
});

describe(getBlockStoryBeats, () => {
  it("heads an older block result's story with its task's kind and the time it was given", () => {
    const [done] = getBlockStoryBeats({
      result: {
        blockId: "block",
        brainPower: 7,
        ceremony: null,
        certificates: [],
        completedMissions: [],
        correct: 5,
        finishedChapter: null,
        fullMeal: { bonus: 0, paid: false },
        missions: [],
        netScore: 3,
        reached: NOTHING_REACHED,
        total: 6,
      },
      taskKind: "practice",
    });

    expect(done).toMatchObject({ netScore: 3, seconds: null, taskKind: "practice", total: 6 });
  });
});

describe(getLessonStoryBeats, () => {
  const result = {
    brainPower: 12,
    ceremony: null,
    certificates: [],
    finishedChapter: { chapterId: CHAPTER_ID, title: "Atoms" },
    reached: NOTHING_REACHED,
    seconds: 300,
    studyBlock: null,
  };

  it("tells a lesson's own story outside the day's session, with the answers the player counted", () => {
    const beats = getLessonStoryBeats({
      answers: { correct: 4, total: 5 },
      lessonId: "lesson",
      result,
    });

    expect(kinds(beats)).toStrictEqual(["done", "chapter"]);
    expect(beats[0]).toMatchObject({ correct: 4, seconds: 300, taskKind: "learn", total: 5 });
  });

  it("tells its session block's story in the day's session, keeping the lesson's chapter and time", () => {
    const beats = getLessonStoryBeats({
      answers: { correct: 4, total: 5 },
      lessonId: "lesson",
      result: {
        ...result,
        studyBlock: {
          blockId: "block",
          brainPower: 12,
          ceremony: null,
          certificates: [],
          completedMissions: ["somethingNew"],
          correct: 0,
          finishedChapter: null,
          fullMeal: { bonus: 20, paid: false },
          missions: [mission("somethingNew", "done")],
          netScore: null,
          reached: NOTHING_REACHED,
          total: 0,
        },
      },
    });

    expect(kinds(beats)).toStrictEqual(["done", "missions", "chapter"]);
    expect(beats[0]).toMatchObject({ correct: 4, seconds: 300, total: 5 });
  });
});

function missions(paid: boolean): StoryBeat {
  return {
    bonus: { amount: 20, paid },
    completed: ["review"],
    id: "missions",
    kind: "missions",
    offered: [mission("review", "done"), mission("somethingNew", paid ? "done" : "todo")],
  };
}

describe(getBeatSound, () => {
  it("plays the fanfare only for a belt, a buddy's change and a certificate", () => {
    expect(getBeatSound(DONE)).toBe("done");
    expect(getBeatSound({ id: "energy", kind: "energy", reached: 80 })).toBe("mission");
    expect(getBeatSound(BELT)).toBe("fanfare");

    expect(
      getBeatSound({
        certificate: CERTIFICATE,
        code: CERTIFICATE.code,
        id: "certificate",
        kind: "certificate",
      }),
    ).toBe("fanfare");
  });

  it("plays the level's sound for the day's last mission and the mission's for any other", () => {
    expect(getBeatSound(missions(false))).toBe("mission");
    expect(getBeatSound(missions(true))).toBe("level");
  });
});
