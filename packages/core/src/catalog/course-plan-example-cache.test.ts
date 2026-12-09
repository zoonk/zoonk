import { AsyncLocalStorage } from "node:async_hooks";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { courseBandsFixture } from "@zoonk/testing/fixtures/library-chapters";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import * as calendarDay from "@zoonk/utils/calendar-day";
import { mainCatalogCacheLife } from "@zoonk/utils/catalog-cache-life";
import { MS_PER_DAY } from "@zoonk/utils/date";
import * as logger from "@zoonk/utils/logger";
import { cacheLife, cacheTag, io } from "next/cache";
import * as navigation from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CachedRead, compileCachedModule } from "../_test-utils/compiled-cache";
import * as cacheTags from "../cache/tags";
import { getExamBlueprintCacheTag } from "../cache/tags";
import { buildPlan } from "../plans/planner/build-plan";
import * as estimate from "./course-estimate";
import * as examDays from "./course-exam-days";
import { type getCoursePlanExample } from "./course-plan-example";
import * as planExample from "./course-plan-example-contract";

type CacheEntry = {
  madeAt: number;
  revalidateAt: number;
  result: Promise<unknown>;
  tags: Set<string>;
};

/** Next.js' default cache profile works a shared entry out again 15 minutes after it was made. */
const DEFAULT_REVALIDATE_MS = 15 * 60 * 1000;

const MS_PER_SECOND = 1000;

/**
 * How long each profile core selects keeps a shared entry before working it out again, as in Main,
 * which keeps catalog reads the longest.
 */
const PROFILE_REVALIDATE_MS: Record<string, number> = {
  catalog: mainCatalogCacheLife.catalog.revalidate * MS_PER_SECOND,
  days: MS_PER_DAY,
  default: DEFAULT_REVALIDATE_MS,
};

type GetCoursePlanExample = typeof getCoursePlanExample;

vi.mock("../plans/planner/build-plan", { spy: true });

/** A cache stand-in that keeps each shared entry for the profile its read selects. */
async function cachePlatform() {
  const sharedEntries = new Map<string, CacheEntry>();
  const requestEntries = new Map<string, CacheEntry>();
  const activeEntry = new AsyncLocalStorage<CacheEntry>();

  function cache(kind: string, id: string, _bound: number, read: CachedRead, args: unknown[]) {
    const entries = kind === "private" ? requestEntries : sharedEntries;
    const key = JSON.stringify([id, args]);
    const tags = new Set<string>();

    const found = entries.get(key);
    const kept = found && found.revalidateAt > Date.now();

    const entry: CacheEntry = kept
      ? found
      : {
          madeAt: Date.now(),
          result: Promise.resolve().then(() => activeEntry.run(entry, () => read(...args))),
          revalidateAt: Date.now() + DEFAULT_REVALIDATE_MS,
          tags,
        };

    entries.set(key, entry);
    return entry.result;
  }

  // Only this module's reads are compiled, so a profile another module selects has no entry here.
  vi.mocked(cacheLife).mockImplementation((profile) => {
    const entry = activeEntry.getStore();

    if (!entry) {
      return;
    }

    const revalidate = typeof profile === "string" ? PROFILE_REVALIDATE_MS[profile] : undefined;

    if (revalidate === undefined) {
      throw new Error(`The cache stand-in doesn't know the ${JSON.stringify(profile)} profile`);
    }

    entry.revalidateAt = entry.madeAt + revalidate;
  });

  vi.mocked(cacheTag).mockImplementation((...tags) => {
    tags.forEach((tag) => activeEntry.getStore()?.tags.add(tag));
  });

  const compiled = await compileCachedModule({
    cache,
    globals: { Date },
    imports: {
      "../cache/tags": cacheTags,
      "./course-estimate": estimate,
      "./course-exam-days": examDays,
      "./course-plan-example-contract": planExample,
      "@zoonk/utils/calendar-day": calendarDay,
      "@zoonk/utils/logger": logger,
      "next/cache": { cacheLife, cacheTag, io },
      "next/navigation": navigation,
    },
    source: new URL("course-plan-example.ts", import.meta.url),
  });

  return {
    expireTag: (tag: string) => {
      sharedEntries.forEach((entry, key) => {
        if (entry.tags.has(tag)) {
          sharedEntries.delete(key);
        }
      });
    },
    getCoursePlanExample: compiled.getCoursePlanExample as GetCoursePlanExample,
    nextRequest: () => requestEntries.clear(),
  };
}

function dayIn(days: number): string {
  return new Date(Date.now() + days * MS_PER_DAY).toISOString().slice(0, 10);
}

function edition(date: string) {
  return {
    check: null,
    citations: [],
    dates: [
      {
        citation: { passage: "Exam day", sourceId: "notice" },
        date,
        kind: "exam",
        label: "Exam",
        startTime: null,
      },
    ],
    noticeUrl: null,
    questionCount: null,
    sourceHash: null,
    timeZone: "UTC",
    year: Number(date.slice(0, 4)),
  };
}

async function examCourse(date: string) {
  const [course, blueprint] = await Promise.all([
    courseFixture({ format: "exam", isPublished: true, visibility: "public" }),
    examBlueprintFixture({ edition: edition(date) }),
  ]);

  const [band] = await courseBandsFixture({ courseId: course.id, levels: ["beginner"] });

  await prisma.examSkillGraph.create({
    data: {
      examBlueprintId: blueprint.id,
      generatedAt: new Date(),
      graph: {
        phases: [{ milestone: null, name: "Exam" }],
        skills: [
          {
            area: null,
            courseIds: [course.id],
            lessons: 1,
            name: band?.skill.name ?? "",
            phase: 0,
            skillId: band?.skill.id ?? "",
            weight: null,
          },
        ],
      },
      language: blueprint.language,
      model: "fixture",
      primaryCourseId: course.id,
      promptVersion: "fixture",
      runId: "fixture",
    },
  });

  return { blueprint, course };
}

describe("the course page's example plan cache", () => {
  afterEach(() => vi.useRealTimers());

  it("renews the selected estimate when the notice changes but its exam day stays the same", async () => {
    const platform = await cachePlatform();
    const { blueprint, course } = await examCourse(dayIn(40));
    vi.mocked(buildPlan).mockClear();
    await platform.getCoursePlanExample(course);
    // An exam's estimate may build again to measure what fits: count each miss as one estimate.
    const perMiss = vi.mocked(buildPlan).mock.calls.length;

    expect(perMiss).toBeGreaterThan(0);

    const first = vi.mocked(buildPlan).mock.calls[0]?.[0].fullMockMinutes;

    await prisma.examBlueprint.update({
      data: {
        structure: {
          formats: [],
          mock: {
            adaptive: false,
            citations: [],
            order: null,
            scoring: { description: "", method: "raw" },
            sections: [{ day: null, kind: "objective", minutes: 90, name: "Paper", questions: 30 }],
            timeLimitMinutes: 90,
            totalQuestions: 30,
          },
          rules: [],
          subjects: [],
        },
      },
      where: { id: blueprint.id },
    });

    platform.expireTag(getExamBlueprintCacheTag(blueprint.id));
    platform.nextRequest();
    await platform.getCoursePlanExample(course);

    expect(buildPlan).toHaveBeenCalledTimes(2 * perMiss);
    expect(vi.mocked(buildPlan).mock.calls[perMiss]?.[0].fullMockMinutes).toBe(90);
    expect(first).not.toBe(90);
  });

  it("renews the selected exam example by the hour and the exam's own day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T12:15:00Z"));
    const platform = await cachePlatform();
    const { blueprint, course } = await examCourse("2026-10-01");

    await prisma.examBlueprint.update({
      data: { edition: { ...edition("2026-10-01"), timeZone: "Pacific/Honolulu" } },
      where: { id: blueprint.id },
    });

    vi.mocked(buildPlan).mockClear();
    const first = await platform.getCoursePlanExample(course);

    expect(first.exam?.days).toStrictEqual(["2026-10-01"]);

    const perMiss = vi.mocked(buildPlan).mock.calls.length;

    expect(perMiss).toBeGreaterThan(0);

    vi.setSystemTime(new Date("2026-09-30T13:16:00Z"));
    platform.nextRequest();
    await platform.getCoursePlanExample(course);

    expect(buildPlan).toHaveBeenCalledTimes(2 * perMiss);

    vi.setSystemTime(new Date("2026-10-01T00:15:00Z"));
    platform.nextRequest();
    const sameExamDay = await platform.getCoursePlanExample(course);

    expect(sameExamDay.exam?.days).toStrictEqual(["2026-10-01"]);
    expect(sameExamDay.pace).toBeNull();

    vi.setSystemTime(new Date("2026-10-01T10:16:00Z"));
    platform.nextRequest();
    const afterExam = await platform.getCoursePlanExample(course);

    expect(afterExam.exam?.days).not.toStrictEqual(["2026-10-01"]);
    expect(afterExam.exam).toMatchObject({ estimated: true, timeZone: "Pacific/Honolulu" });
    expect(afterExam.pace?.minutes).toBe(30);
  });
});
