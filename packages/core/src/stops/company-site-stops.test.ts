import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSiteSession } from "../_test-utils/mock-session";
import { getChallenge } from "../checkpoints/get-challenge";
import { getCheckpoint } from "../checkpoints/get-checkpoint";
import { writingPromptRunFixture } from "../exams/essays/_test-utils/writing-prompt-run";
import { getEssay } from "../exams/essays/get-essay";
import { startWriting } from "../exams/essays/start-writing";
import { getMock } from "../exams/mocks/get-mock";
import { getCallPage } from "../language/conversations/get-call-page";
import { getPlayableLibraryLesson } from "../lesson-player/get-playable-library-lesson";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { daysAgo, dueSkillFixture } from "../sessions/_test-utils/session-goal";
import { type StudyBlockOpening } from "../sessions/block-opening-contract";
import { getStudyBlock } from "../sessions/get-study-block";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { playLesson, startedStop } from "./_test-utils/play-stop";
import { writePrompt } from "./_test-utils/writing-prompt";
import { type GoalStop } from "./goal-next-contract";
import { startStop } from "./start-stop";

type Fixture = Awaited<ReturnType<typeof pathGoalFixture>>;
type Reached = { fixture: Fixture; stopKey: string };

/** The learner's goal and everything it teaches, as they'd be on the company's own site. */
async function openOnSite({ chapters, goal, lessons, skills, user }: Fixture) {
  const { id: organizationId } = await organizationFixture({ kind: "brand" });
  const owned = { organizationId };
  const { id: courseId } = await courseFixture(owned);

  await Promise.all([
    db
      .update(tables.goals)
      .set({ ...owned, primaryCourseId: courseId })
      .where(eq(tables.goals.id, goal.id)),
    db
      .update(tables.chapters)
      .set({ ...owned, homeCourseId: courseId })
      .where(matching.chapters({ id: { in: chapters.map(({ chapter }) => chapter.id) } })),
    db
      .update(tables.lessons)
      .set(owned)
      .where(matching.lessons({ id: { in: lessons.map((lesson) => lesson.id) } })),
    db
      .update(tables.items)
      .set(owned)
      // A mock's questions are its exam's, whoever prepares for it.
      .where(matching.items({ mockOnly: false, skillId: { in: skills.map((skill) => skill.id) } })),
  ]);

  mockSiteSession({ organizationId, userId: user.id });
}

function subscribe(userId: string) {
  return db
    .insert(tables.subscriptions)
    .values({ plan: "plus", provider: "zoonk", referenceId: userId, status: "active" })
    .returning()
    .then(foundRow);
}

async function settleBefore({ fixture, position }: { fixture: Fixture; position: number }) {
  await settleItems({
    ids: fixture.items.filter((item) => item.position < position).map(({ id }) => id),
  });
}

async function firstBlock(): Promise<{ closer: Fixture["items"][number]; fixture: Fixture }> {
  const fixture = await pathGoalFixture();

  const closer = pick(
    fixture.items.filter(({ kind }) => kind !== "lesson"),
    0,
  );

  return { closer, fixture };
}

async function reachedStageEnd() {
  const fixture = await pathGoalFixture({
    chapters: ["How shares work", "Living on dividends"].map((title) => ({ lessons: 9, title })),
  });

  const fight = pick(
    fixture.items.filter(({ kind }) => kind === "boss"),
    0,
  );

  return { fight, fixture };
}

/** An exam goal `studied` lessons in, whose exam has a written test. */
async function examGoal(studied: number) {
  const sections = [
    { day: null, kind: "objective", minutes: 30, name: "Math", questions: 18 },
    {
      day: null,
      kind: "written",
      minutes: 70,
      name: "Written test",
      questions: 1,
      tasks: [{ count: 1, description: "Explain a cause", key: "short", lines: 20, points: 70 }],
    },
  ];

  const blueprint = await examBlueprintFixture({
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "How it's scored", method: "raw" },
        sections: studied === FIRST_LONG_TASK ? sections.slice(0, 1) : sections,
        timeLimitMinutes: 100,
        totalQuestions: 19,
      },
      rules: [],
      subjects: [],
    },
  });

  const fixture = await pathGoalFixture({
    chapters: [1, 2, 3].map((part) => ({ lessons: 9, title: `Algebra ${part}` })),
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
  });

  const next = pick(
    fixture.items.filter(({ kind }) => kind === "lesson"),
    studied,
  );

  await settleBefore({ fixture, position: next.position });
  return { blueprint, fixture };
}

const FIRST_LONG_TASK = 15;

/** Every kind of stop a plan schedules, at the moment it's next. A new kind fails the type check here. */
const REACHED: Record<GoalStop["kind"], () => Promise<Reached>> = {
  call: async () => {
    const fixture = await pathGoalFixture({
      chapters: ["At the café", "At the station"].map((title) => ({ lessons: 2, title })),
      goal: { kind: "language", targetLanguage: "es" },
    });

    await Promise.all([
      subscribe(fixture.user.id),
      settleBefore({ fixture, position: 2 }),
      db
        .update(tables.chapters)
        .set({ targetLanguage: "es" })
        .where(
          matching.chapters({ id: { in: fixture.chapters.map(({ chapter }) => chapter.id) } }),
        ),
    ]);

    return { fixture, stopKey: `checkpoint:lesson:${pick(fixture.items, 0).lessonId}` };
  },
  essay: async () => {
    const studied = FIRST_LONG_TASK + 3;
    const { fixture } = await examGoal(studied);

    const session = await studySessionFixture({
      goalId: fixture.goal.id,
      localDate: new Date(PATH_TODAY.getTime() - MS_PER_DAY),
      userId: fixture.user.id,
    });

    await studySessionBlockFixture({
      completedAt: daysAgo(1),
      kind: "practice",
      payload: { longTask: { kind: "test", lessons: FIRST_LONG_TASK } },
      sessionId: session.id,
      status: "completed",
    });

    writePrompt();

    const prompt = await writingPromptRunFixture({
      count: 1,
      goalId: fixture.goal.id,
      taskKey: "short",
      userId: fixture.user.id,
    });

    await prompt.write();

    return { fixture, stopKey: `essay:${studied}` };
  },
  lesson: async () => {
    const { fixture } = await firstBlock();
    return { fixture, stopKey: `lesson:${pick(fixture.lessons, 0).id}` };
  },
  mistakes: async () => {
    const { fight, fixture } = await reachedStageEnd();
    await settleBefore({ fixture, position: fight.position + 1 });

    const skillId = pick(fixture.skills, 0).id;
    const item = foundRow(await db.query.items.findFirst({ where: { skillId } }));

    const session = await studySessionFixture({
      goalId: fixture.goal.id,
      localDate: new Date(PATH_TODAY.getTime() - MS_PER_DAY),
      userId: fixture.user.id,
    });

    await Promise.all([
      mistakeFixture({ createdAt: daysAgo(3), itemId: item.id, skillId, userId: fixture.user.id }),
      studySessionBlockFixture({
        completedAt: daysAgo(1),
        kind: "learn",
        lessonId: pick(fixture.lessons, 0).id,
        sessionId: session.id,
        status: "completed",
      }),
    ]);

    const next = fixture.items.find((stop) => stop.position > fight.position);
    return { fixture, stopKey: `mistakes:${next?.stage}` };
  },
  mock: async () => {
    const { blueprint, fixture } = await examGoal(FIRST_LONG_TASK);

    await Promise.all([
      subscribe(fixture.user.id),
      db
        .update(tables.items)
        .set({ examBlueprintId: blueprint.id, mockOnly: true })
        .where(matching.items({ skillId: { in: fixture.skills.map((skill) => skill.id) } })),
    ]);

    return { fixture, stopKey: `mock:${FIRST_LONG_TASK}` };
  },
  practice: async () => {
    const { closer, fixture } = await firstBlock();
    await settleBefore({ fixture, position: closer.position });
    return { fixture, stopKey: `practice:lesson:${pick(fixture.lessons, 0).id}` };
  },
  review: async () => {
    const { fixture } = await firstBlock();
    const { lesson, steps } = pick(pick(fixture.chapters, 0).rows, 0);

    await dueSkillFixture({ skillId: pick(fixture.skills, 8).id, userId: fixture.user.id });
    await startedStop({ goalId: fixture.goal.id, stopKey: `lesson:${lesson.id}` });
    await playLesson({ lessonId: lesson.id, steps });
    return { fixture, stopKey: `review:${PATH_TODAY.toISOString().slice(0, 10)}` };
  },
  test: async () => {
    const { blueprint, fixture } = await examGoal(FIRST_LONG_TASK);

    await db
      .update(tables.items)
      .set({ examBlueprintId: blueprint.id })
      .where(matching.items({ skillId: { in: fixture.skills.map((skill) => skill.id) } }));

    return { fixture, stopKey: `test:${FIRST_LONG_TASK}` };
  },
  trickster: async () => {
    const { fight, fixture } = await reachedStageEnd();
    await settleBefore({ fixture, position: fight.position });
    return { fixture, stopKey: `boss:${fight.stage}` };
  },
};

/** The screen a started stop opens on, as its page reads it. */
async function readScreen(opening: StudyBlockOpening) {
  switch (opening.kind) {
    case "lesson":
      return getPlayableLibraryLesson({ lessonId: opening.lessonId });
    case "session":
      return getStudyBlock({ blockId: opening.blockId ?? "", sessionId: opening.sessionId });
    case "challenge":
      return getChallenge({ input: { timeZone: PATH_ZONE }, planItemId: opening.planItemId });
    case "checkpoint": {
      const call = await getCallPage({ blockId: opening.blockId, kind: "checkpoint" });
      return call.status === "ready" ? call : getCheckpoint(opening.blockId);
    }
    case "mock":
      return getMock(opening.blockId);
    case "essay":
      await startWriting({ blockId: opening.blockId });
      return getEssay({ blockId: opening.blockId, timeZone: PATH_ZONE });
    case "mistakesPractice":
      return getMistakePractice({
        blockId: opening.blockId,
        includeAllFormats: true,
        timeZone: PATH_ZONE,
      });
    case "changed":
    case "today":
    case "unwrittenLesson":
      throw new Error(`Expected the stop's screen, got ${opening.kind}`);
    default:
      return opening satisfies never;
  }
}

describe("a plan studied on a company's site", () => {
  it.each(Object.entries(REACHED))("starts and opens a %s", async (kind, reach) => {
    freezeClock();
    vi.setSystemTime(PATH_NOW);

    const { fixture, stopKey } = await reach();
    await openOnSite(fixture);

    const started = await startStop({
      afterWriting: true,
      goalId: fixture.goal.id,
      stopKey,
      timeZone: PATH_ZONE,
    });

    if (started.status !== "started") {
      throw new Error(`Expected a ${kind}, got ${JSON.stringify(started)}`);
    }

    expect(started.stop.kind).toBe(kind);
    await expect(readScreen(started.opening)).resolves.toMatchObject({ status: "ready" });
  });
});
