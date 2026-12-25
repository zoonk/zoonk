import {
  type CompletionStory,
  type StoryBeat,
} from "@zoonk/core/sessions/completion-story-contract";
import { type Mission } from "@zoonk/core/sessions/missions";
import { NOTHING_REACHED } from "@zoonk/core/sessions/reached";
import { describe, expect, it } from "vitest";
import { getOnboardingMissionBeats } from "./onboarding-mission-beats";
import { getBlockStoryBeats, getEarnedBeats, getLessonStoryBeats } from "./story-beats";

type EarnedResult = Parameters<typeof getEarnedBeats>[0];

const MILESTONE_ID = "0198f4a2-0000-7000-8000-000000000001";
const CHAPTER_ID = "0198f4a2-0000-7000-8000-000000000002";
const COMPLETION_ID = "0198f4a2-0000-7000-8000-000000000003";

const CERTIFICATE: EarnedResult["certificates"][number] = {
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

const NOTHING_EARNED: EarnedResult = {
  ceremony: null,
  certificates: [],
  id: "result",
  missions: null,
  reached: NOTHING_REACHED,
};

function mission(kind: Mission["kind"], status: Mission["status"]): Mission {
  return { done: status === "done" ? 1 : 0, kind, status, total: 1 };
}

function story(beats: StoryBeat[]): CompletionStory {
  return { beats, completionId: COMPLETION_ID, version: 1 };
}

function kinds(beats: readonly { kind: string }[]) {
  return beats.map((beat) => beat.kind);
}

const DONE: StoryBeat = {
  brainPower: 12,
  correct: 8,
  id: "done",
  kind: "done",
  netScore: null,
  stage: null,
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

describe(getBlockStoryBeats, () => {
  it("tells core's story as sent", () => {
    const beats: StoryBeat[] = [DONE, { id: "energy", kind: "energy", reached: 80 }];

    expect(getBlockStoryBeats({ story: story(beats) })).toStrictEqual(beats);
  });

  it("lets a new belt's screen say its first level, so that level gets no screen", () => {
    const level: StoryBeat = {
      brainPower: 7500,
      color: "orange",
      id: "level",
      kind: "level",
      level: 1,
    };

    expect(kinds(getBlockStoryBeats({ story: story([DONE, level, BELT]) }))).toStrictEqual([
      "done",
      "milestone",
    ]);
  });

  it("keeps a level reached in a belt the learner already wears", () => {
    const level: StoryBeat = {
      brainPower: 1240,
      color: "yellow",
      id: "level",
      kind: "level",
      level: 3,
    };

    expect(kinds(getBlockStoryBeats({ story: story([DONE, level, BELT]) }))).toStrictEqual([
      "done",
      "level",
      "milestone",
    ]);
  });
});

describe(getEarnedBeats, () => {
  it("shows what a result earned in the story's order", () => {
    const beats = getEarnedBeats({
      ...NOTHING_EARNED,
      ceremony: { id: MILESTONE_ID, key: "pixel", kind: "glasses", shownAt: null },
      certificates: [CERTIFICATE],
      finishedChapter: { chapterId: CHAPTER_ID, title: "Atoms" },
      missions: {
        completed: ["somethingNew"],
        missions: [mission("somethingNew", "done"), mission("review", "todo")],
      },
      reached: { energy: 80, level: { brainPower: 3501, color: "yellow", level: 3 } },
    });

    expect(kinds(beats)).toStrictEqual([
      "level",
      "energy",
      "missions",
      "milestone",
      "certificate",
      "chapter",
    ]);

    expect(beats[0]).toMatchObject({ brainPower: 3501, color: "yellow", level: 3 });
  });

  it("gives missions no screen when the result finished none", () => {
    expect(
      getEarnedBeats({
        ...NOTHING_EARNED,
        missions: { completed: [], missions: [mission("review", "todo")] },
      }),
    ).toStrictEqual([]);
  });

  it("skips a ceremony of a kind the story has no screen for", () => {
    expect(
      getEarnedBeats({
        ...NOTHING_EARNED,
        ceremony: { id: MILESTONE_ID, key: "first", kind: "certificate", shownAt: null },
      }),
    ).toStrictEqual([]);
  });

  it.each(["2026-12-02T09:00:00.000Z"])(
    "carries the certificate acknowledgement from award fields (%s)",
    (shownAt) => {
      const certificate = { ...CERTIFICATE, shownAt };

      expect(
        getEarnedBeats({
          ceremony: null,
          certificates: [certificate],
          id: "mock",
          missions: null,
          reached: NOTHING_REACHED,
        }),
      ).toStrictEqual([
        {
          certificate,
          code: certificate.code,
          id: `certificate:${certificate.code}`,
          kind: "certificate",
          shownAt,
        },
      ]);
    },
  );
});

describe("a call's earned screens", () => {
  it("end on the stage the call completed, after the awards it earned", () => {
    const stageWon = {
      brainPower: 120,
      by: "call",
      id: "stage:call",
      kind: "stageWon",
      lessonsDone: 10,
      next: null,
      number: 4,
    } as const;

    const beats = getEarnedBeats({
      ceremony: null,
      certificates: [CERTIFICATE],
      finishedBlock: null,
      id: "call",
      missions: null,
      reached: NOTHING_REACHED,
      stageWon,
    });

    expect(kinds(beats)).toStrictEqual(["certificate", "stageWon"]);
  });
});

describe("a mock's earned screens", () => {
  it("open on the week's rings when the mock made its day studied, before the Energy it reached", () => {
    const days = Array.from({ length: 7 }, (_, index) => ({
      date: `2026-12-${String(14 + index).padStart(2, "0")}`,
      studied: index === 1,
    }));

    const week = {
      days,
      id: "week:mock",
      kind: "week",
      reminder: null,
      today: "2026-12-15",
    } as const;

    expect(
      kinds(
        getEarnedBeats({
          ceremony: null,
          certificates: [],
          id: "mock",
          missions: null,
          reached: { ...NOTHING_REACHED, energy: 60 },
          week,
        }),
      ),
    ).toStrictEqual(["week", "energy"]);
  });
});

describe(getLessonStoryBeats, () => {
  const lesson = { answers: { correct: 4, total: 5 }, lessonId: "lesson" };

  it("ends a preview, which has no story, on the answers the player counted", () => {
    expect(
      getLessonStoryBeats({ ...lesson, result: { brainPower: 12, studyBlock: null } }),
    ).toStrictEqual([{ ...DONE, correct: 4, id: "done:lesson", total: 5 }]);
  });

  it("tells its session block's story in the day's session", () => {
    const beats: StoryBeat[] = [DONE, BELT];

    expect(
      getLessonStoryBeats({
        ...lesson,
        result: { brainPower: 12, story: story([DONE]), studyBlock: { story: story(beats) } },
      }),
    ).toStrictEqual(beats);
  });
});

function openMission(key: "courses" | "studyTools", total: number) {
  return { done: 0, key, state: "open" as const, steps: [], total };
}

describe(getOnboardingMissionBeats, () => {
  it("names the mission Today goes on to, the current goal's first, not the list's first open", () => {
    const beats = getOnboardingMissionBeats({
      finished: ["firstSteps"],
      missions: [
        { done: 4, key: "firstSteps", state: "done", steps: [], total: 4 },
        openMission("studyTools", 6),
        openMission("courses", 3),
      ],
      next: { mission: "courses", step: "placement" },
    });

    expect(beats).toStrictEqual([
      {
        id: "onboardingMission:firstSteps",
        kind: "onboardingMission",
        mission: "firstSteps",
        next: { mission: "courses", steps: 3 },
        steps: 4,
      },
    ]);
  });
});
