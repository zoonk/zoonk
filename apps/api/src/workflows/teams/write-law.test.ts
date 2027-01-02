import { SPENT_ON } from "@zoonk/ai/provenance/ai-generation-event";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { inTurn } from "../../../../../packages/core/src/_utils/in-turn";
import { giveEveryone } from "../../../../../packages/core/src/teams/_test-utils/give-everyone";
import {
  listLawGivings,
  listLawJobs,
  outlineLaw,
  readOurs,
} from "../../../../../packages/core/src/teams/_test-utils/law-jobs";
import { makeTeamsWorld } from "../../../../../packages/core/src/teams/_test-utils/teams-world";
import { readOurCourse } from "../../../../../packages/core/src/teams/required/read-our-course";
import { askForLaws } from "../../../../../packages/core/src/teams/writing/ask-for-law";
import { getStartMock } from "../_test-utils/start-mock";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { teamsJobWorkflow } from "./teams-job-workflow";

type Writing = { analytics?: unknown; lessonId: string; payer: unknown; wait: unknown };

/** The writings asked for, in order. Each one is there as soon as it's asked for, but for those that fail. */
function everyLessonIsWritten({ fails }: { fails?: string } = {}): Writing[] {
  const asked: Writing[] = [];

  getStartMock().mockImplementation(async (workflow, args) => {
    if (workflow === lessonContentWorkflow) {
      const [writing] = args as [Writing];
      asked.push(writing);

      await db
        .update(tables.lessons)
        .set(
          writing.lessonId === fails
            ? { contentStatus: "failed", setAsideAt: new Date() }
            : { contentStatus: "completed" },
        )
        .where(eq(tables.lessons.id, writing.lessonId));
    }

    return { runId: "writing-run" } as never;
  });

  return asked;
}

/** What the company that asked last had owed, then what its end owes whoever waited. */
async function runWhatIsOwed(cardId: string): Promise<void> {
  await teamsJobWorkflow(foundRow((await listLawJobs(cardId)).at(-1)));
  await inTurn(await listLawGivings(cardId), (job) => teamsJobWorkflow(job));
}

async function giveTo(cardId: string, languages: string[]) {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ languages });

  const { id: trainingId } = foundRow(
    await world.db
      .insert(tables.teamsTrainings)
      .values({ cardId, state: "ready", title: cardId })
      .returning(),
  );

  await giveEveryone(world, trainingId);
  const { organizationId, people } = world;

  await db.transaction((tx) =>
    askForLaws(tx, {
      now: new Date(),
      organizationId,
      trainingIds: [trainingId],
      userId: people.maya.userId,
    }),
  );

  return {
    countWorks: () => world.db.$count(tables.teamsWorks, matching.teamsWorks({ trainingId })),
    world,
  };
}

describe("writing a law's course", () => {
  beforeEach(() => {
    vi.mocked(getRun).mockReturnValue({
      exists: Promise.resolve(true),
      returnValue: Promise.resolve({ status: "ready" }),
      status: Promise.resolve("completed"),
    } as unknown as ReturnType<typeof getRun>);
  });

  it("writes its lessons, then the questions about them, in each language in turn, with nobody's money", async () => {
    const CARD = "us-customer-data";
    await outlineLaw(CARD);
    const { countWorks } = await giveTo(CARD, ["en", "es"]);
    const asked = everyLessonIsWritten();

    await runWhatIsOwed(CARD);

    const { brief, courses } = await readOurs(CARD);
    const [english, spanish] = courses.map(({ lessons }) => lessons.map(({ id }) => id));
    const ids = asked.map(({ lessonId }) => lessonId);

    expect(ids.slice(0, english?.length)).toStrictEqual(english);
    expect(ids.slice(english?.length)).toStrictEqual(spanish);

    expect(asked.map(({ analytics, payer, wait }) => ({ analytics, payer, wait }))).toStrictEqual(
      ids.map(() => ({
        analytics: { spentOn: SPENT_ON[0] },
        payer: { holdId: null },
        wait: "later",
      })),
    );

    expect(courses.every(({ isReady }) => isReady)).toBe(true);
    expect(brief).toMatchObject({ going: [] });

    await expect(countWorks()).resolves.toBe(10);
  });

  it("tries each lesson once, the questions of a language that's said again included", async () => {
    const CARD = "us-phishing-cards";
    await outlineLaw(CARD);
    await giveTo(CARD, ["en", "es"]);
    const { courses } = await readOurs(CARD);
    const failed = courses[1]?.lessons.find(({ isTest }) => isTest)?.id;
    const asked = everyLessonIsWritten({ fails: failed });

    await runWhatIsOwed(CARD);

    expect(asked.filter(({ lessonId }) => lessonId === failed)).toHaveLength(1);
  });

  it("stops at a lesson that failed, asks no question about it, and leaves the next ask only what's missing", async () => {
    const CARD = "us-ai-at-work";
    await outlineLaw(CARD);
    const { countWorks } = await giveTo(CARD, ["en"]);
    const { courses } = await readOurs(CARD);
    const lessons = courses[0]?.lessons ?? [];
    const failed = lessons[2]?.id;
    const test = lessons.find(({ isTest }) => isTest)?.id;
    const first = everyLessonIsWritten({ fails: failed });

    await runWhatIsOwed(CARD);

    expect(first.map(({ lessonId }) => lessonId)).not.toContain(test);

    await expect(countWorks()).resolves.toBe(0);

    await expect(readOurCourse({ cardId: CARD, locale: "en" })).resolves.toMatchObject({
      course: "waiting",
      hasFailed: true,
    });

    // Another company gives it, and it's whole for both.
    const other = await giveTo(CARD, ["en"]);
    const again = everyLessonIsWritten();
    await runWhatIsOwed(CARD);

    expect(again.map(({ lessonId }) => lessonId)).toStrictEqual([failed, test]);

    await expect(countWorks()).resolves.toBe(10);
    await expect(other.countWorks()).resolves.toBe(10);
  });
});
