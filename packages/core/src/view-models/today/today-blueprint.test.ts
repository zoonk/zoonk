import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getMockOptions } from "../../exams/mocks/get-mock-options";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { getGoalUploadRequest } from "../../library/sources/goal-upload-request";
import { listGoalChangeNotices } from "../../library/sources/source-change-notices";
import { listCurrentUserMistakes } from "../../mistakes/list-current-user-mistakes";
import {
  SESSION_NOW,
  checkpointItemFixture,
  sessionGoalFixture,
} from "../../sessions/_test-utils/session-goal";
import { openStudyDay } from "../../sessions/open-study-day";
import { getSyllabusView } from "../syllabus/get-syllabus-view";
import { getTodayView } from "./get-today-view";

// Vitest lacks Next's request cache; this observes bypassing reads, while the production harness proves one shared read per request.
vi.mock("../../library/exams/read-exam-blueprint", async (importOriginal) => {
  const actual = await importOriginal<{
    readLearnerExamBlueprint: typeof readLearnerExamBlueprint;
  }>();

  return { ...actual, readLearnerExamBlueprint: vi.fn(actual.readLearnerExamBlueprint) };
});

const citation = { passage: "", sourceId: "notice" };

async function setup() {
  const user = await userFixture();

  const blueprint = await examBlueprintFixture({
    edition: {
      check: null,
      citations: [],
      dates: [{ citation, date: "2026-11-08", kind: "exam", label: "Day 1", startTime: "13:30" }],
      noticeUrl: null,
      questionCount: 90,
      sourceHash: null,
      timeZone: "America/Sao_Paulo",
      year: 2026,
    },
    name: "ENEM",
  });

  const { goal, plan } = await sessionGoalFixture({
    goal: {
      examBlueprintId: blueprint.id,
      kind: "exam",
      targetDate: new Date("2026-11-08T00:00:00Z"),
    },
    userId: user.id,
  });

  await checkpointItemFixture({
    kind: "mock",
    planId: plan.id,
    position: 99,
    scheduledFor: new Date("2026-10-04T00:00:00Z"),
  });

  mockSession(user.id);
  return { blueprint, goal };
}

async function loadToday(goalId: string) {
  const today = await getTodayView({});

  await Promise.all([
    getMockOptions({ goalId }),
    listCurrentUserMistakes({ goalId, limit: 1, offset: 0, status: "open" }),
    getSyllabusView({ goalId }),
    listGoalChangeNotices({ goalId }),
    getGoalUploadRequest({ goalId }),
  ]);

  return today;
}

async function countBlueprintReads(goalId: string) {
  vi.mocked(readLearnerExamBlueprint).mockClear();
  const findUnique = vi.spyOn(prisma.examBlueprint, "findUnique");
  const { result, writes } = await countDatabaseStatements(() => loadToday(goalId));
  const fullRows = findUnique.mock.calls.filter(([args]) => !args.select).length;

  const factReads = vi
    .mocked(readLearnerExamBlueprint)
    .mock.calls.map(([{ blueprintId }]) => blueprintId);

  findUnique.mockRestore();

  return {
    direct: fullRows - factReads.length,
    factBlueprintIds: [...new Set(factReads)],
    today: result,
    writes,
  };
}

describe("Today's exam blueprint reads", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["unopened", "opened"] as const)(
    "reads the goal's blueprint once per request on an %s day",
    async (day) => {
      const { blueprint, goal } = await setup();

      if (day === "opened") {
        await openStudyDay({
          goalId: goal.id,
          keepEmpty: true,
          shownDate: "2026-09-30",
          timeZone: "UTC",
        });
      }

      const reads = await countBlueprintReads(goal.id);

      expect(reads.today.status).toBe("ready");

      if (reads.today.status !== "ready") {
        throw new Error("Expected Today");
      }

      expect(reads.today.today.weeklyChallenge).toMatchObject({ kind: "mock" });

      expect(reads).toMatchObject({ direct: 0, factBlueprintIds: [blueprint.id], writes: 0 });
    },
  );
});
