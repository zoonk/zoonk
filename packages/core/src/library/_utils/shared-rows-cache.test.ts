import { AsyncLocalStorage } from "node:async_hooks";
import { classifySkillLevels } from "@zoonk/ai/tasks/language/skill-levels";
import * as database from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  chapterSkillFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture, skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { afterEach, describe, expect, it, vi } from "vitest";
import { passkeyFixture } from "../../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { type CachedRead, compileCachedModule } from "../../_test-utils/compiled-cache";
import { mockAdminSession } from "../../_test-utils/mock-session";
import { withApproval } from "../../_test-utils/staff-approval";
import * as cacheTagEach from "../../cache/cache-tag-each";
import * as cacheTags from "../../cache/tags";
import { renameCourseForAdmin } from "../../courses/rename-course";
import {
  approve,
  proposeFix,
  signInApprover,
  signInProposer,
} from "../../staff/content-fixes/_test-utils/content-fix-steps";
import { attachChapterToCourse } from "../chapters/attach-course-chapter";
import { addSkillsPrerequisites } from "../skills/create-skill";
import { mergeSkillForAdmin } from "../skills/merge-skill";
import { tagSkillLevels } from "../skills/tag-skill-levels";
import type * as sharedRows from "./shared-rows";

vi.mock("@zoonk/ai/tasks/language/skill-levels", () => ({ classifySkillLevels: vi.fn() }));

type CacheEntry = { result: Promise<unknown>; tags: Set<string> };

/** Main's cache: an entry stays until a write expires one of the tags its read carried. */
async function mainSharedRows() {
  const entries = new Map<string, CacheEntry>();
  const activeTags = new AsyncLocalStorage<Set<string>>();

  function cache(_kind: string, id: string, _boundArgs: number, read: CachedRead, args: unknown[]) {
    const key = JSON.stringify([id, args]);
    const tags = new Set<string>();

    const entry = entries.get(key) ?? {
      result: Promise.resolve().then(() => activeTags.run(tags, () => read(...args))),
      tags,
    };

    entries.set(key, entry);
    return entry.result;
  }

  vi.mocked(cacheTag).mockImplementation((...tags) => {
    tags.forEach((tag) => activeTags.getStore()?.add(tag));
  });

  vi.mocked(revalidateTag).mockImplementation((tag) => {
    entries.forEach((entry, key) => {
      if (entry.tags.has(tag)) {
        entries.delete(key);
      }
    });
  });

  const compiled = await compileCachedModule({
    cache,
    imports: {
      "../../cache/cache-tag-each": cacheTagEach,
      "../../cache/tags": cacheTags,
      "@zoonk/db": database,
      "next/cache": { cacheLife, cacheTag },
    },
    source: new URL("shared-rows.ts", import.meta.url),
  });

  return compiled as typeof sharedRows;
}

async function signInAdmin() {
  const admin = await userFixture({ role: "admin" });
  mockAdminSession(admin.id);
  return passkeyFixture(admin.id);
}

describe("the Library rows Main keeps for learners' plans", () => {
  afterEach(() => {
    vi.mocked(cacheTag).mockReset();
    vi.mocked(revalidateTag).mockReset();
  });

  it("moves every row to the survivor once Admin merges a skill", async () => {
    const rows = await mainSharedRows();

    const [duplicate, survivor, dependent, lesson, chapter] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
      libraryLessonFixture(),
      libraryChapterFixture(),
    ]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: duplicate.id }),
      chapterSkillFixture({ chapterId: chapter.id, skillId: duplicate.id }),
      skillPrerequisiteFixture({ prerequisiteId: duplicate.id, skillId: dependent.id }),
    ]);

    const edgesTo = (prerequisite: string) =>
      rows.getSkillPrerequisiteRows(rows.toIdKey([prerequisite, dependent.id]));

    const read = async () => ({
      chapter: await rows.getChapterSkillRows([chapter.id]),
      duplicateEdges: await edgesTo(duplicate.id),
      lesson: await rows.getLessonSkillRows([lesson.id]),
      survivorEdges: await edgesTo(survivor.id),
    });

    await expect(read()).resolves.toMatchObject({
      chapter: [{ skillId: duplicate.id }],
      duplicateEdges: [{ prerequisiteId: duplicate.id }],
      lesson: [{ skillId: duplicate.id }],
      survivorEdges: [],
    });

    const key = await signInAdmin();

    await expect(
      withApproval(key, (approval) =>
        mergeSkillForAdmin({ approval, duplicateId: duplicate.id, survivorId: survivor.id }),
      ),
    ).resolves.toMatchObject({ status: "merged" });

    await expect(read()).resolves.toMatchObject({
      chapter: [{ skillId: survivor.id }],
      duplicateEdges: [],
      lesson: [{ skillId: survivor.id }],
      survivorEdges: [{ prerequisiteId: survivor.id }],
    });
  });

  it("shows the skills an outline tags a chapter with after Main kept it without them", async () => {
    const rows = await mainSharedRows();

    const [course, chapter, skill] = await Promise.all([
      courseFixture(),
      libraryChapterFixture(),
      skillFixture(),
    ]);

    await expect(rows.getChapterSkillRows([chapter.id])).resolves.toStrictEqual([]);

    await attachChapterToCourse({
      chapterId: chapter.id,
      courseId: course.id,
      level: "beginner",
      position: 0,
      skillIds: [skill.id],
    });

    await expect(rows.getChapterSkillRows([chapter.id])).resolves.toMatchObject([
      { skillId: skill.id },
    ]);
  });

  it("shows a prerequisite goal skills add between skills Main kept apart", async () => {
    const rows = await mainSharedRows();
    const [skill, prerequisite] = await Promise.all([skillFixture(), skillFixture()]);
    const ids = rows.toIdKey([skill.id, prerequisite.id]);

    await expect(rows.getSkillPrerequisiteRows(ids)).resolves.toStrictEqual([]);

    await addSkillsPrerequisites(new Map([[skill.id, [prerequisite.id]]]));

    await expect(rows.getSkillPrerequisiteRows(ids)).resolves.toStrictEqual([
      { prerequisiteId: prerequisite.id, skillId: skill.id },
    ]);
  });

  it("shows the CEFR level the sweep places a skill at", async () => {
    const rows = await mainSharedRows();

    const skill = await skillFixture({ language: "en", level: "beginner", targetLanguage: "es" });

    await expect(rows.getSkillLevelRows([skill.id])).resolves.toMatchObject([{ cefrLevel: null }]);

    vi.mocked(classifySkillLevels).mockResolvedValue({
      data: { levels: [{ id: skill.id, level: "A1" }], modes: [] },
    } as unknown as Awaited<ReturnType<typeof classifySkillLevels>>);

    await expect(
      tagSkillLevels({
        batch: { skillIds: [skill.id], targetLanguage: "es" },
        workflowRunId: `run-${crypto.randomUUID()}`,
      }),
    ).resolves.toBe(1);

    await expect(rows.getSkillLevelRows([skill.id])).resolves.toMatchObject([{ cefrLevel: "A1" }]);
  });

  it("shows a chapter staff renamed", async () => {
    const rows = await mainSharedRows();
    const chapter = await libraryChapterFixture({ title: "Old title" });

    await expect(rows.getChapterTitleRows([chapter.id])).resolves.toMatchObject([
      { title: "Old title" },
    ]);

    await signInProposer();

    const fix = await proposeFix({
      changes: [{ id: chapter.id, model: "Chapter", set: { title: "New title" } }],
      reason: "Fix the chapter title.",
    });

    const { key } = await signInApprover();

    await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(rows.getChapterTitleRows([chapter.id])).resolves.toMatchObject([
      { title: "New title" },
    ]);
  });

  it("shows a course Admin renamed on its card", async () => {
    const rows = await mainSharedRows();
    const course = await courseFixture({ isPublished: true });

    await expect(rows.getCourseCardRows([course.id])).resolves.toMatchObject([
      { title: course.title },
    ]);

    const key = await signInAdmin();

    await expect(
      withApproval(key, (approval) =>
        renameCourseForAdmin({
          approval,
          courseId: course.id,
          slug: course.slug,
          title: "Renamed",
        }),
      ),
    ).resolves.toMatchObject({ status: "renamed" });

    await expect(rows.getCourseCardRows([course.id])).resolves.toMatchObject([
      { title: "Renamed" },
    ]);
  });
});
