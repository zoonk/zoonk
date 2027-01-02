import { getVercelOidcToken } from "@vercel/oidc";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { passkeyFixture } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockAdminSession } from "../_test-utils/mock-session";
import { withApproval } from "../_test-utils/staff-approval";
import { renameCourseForAdmin } from "../courses/rename-course";
import { attachChapterToCourse } from "../library/chapters/attach-course-chapter";
import { claimLibraryGeneration } from "../library/claims/generation-claim";
import { pullLessonForFix } from "../library/quality/pull-lesson-for-fix";
import { revalidateCacheTags } from "./revalidate-cache-tags";
import { collectCourseContentTags, notifyCourseContent } from "./revalidate-course-content";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCacheTag,
  getCourseRouteCacheTag,
  getExamBlueprintCacheTag,
  getExamCacheTag,
  getLibraryLessonCacheTag,
} from "./tags";

function sentTags(fetch: ReturnType<typeof vi.fn>): unknown[] {
  return fetch.mock.calls.map((call): unknown => {
    const init: RequestInit = call[1];
    return typeof init.body === "string" ? JSON.parse(init.body) : null;
  });
}

describe("course cache notifications", () => {
  it("reaches every protected cache in a preview, each its own way", async () => {
    vi.mocked(getVercelOidcToken).mockResolvedValue("provider-token");
    vi.stubEnv("VERCEL_ENV", "preview");
    vi.stubEnv("ZOONK_APP", "api");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    vi.stubEnv("SITES_APP_URL", "https://sites.zoonk.app");
    vi.stubEnv("PEOPLE_APP_URL", "https://people.zoonk.me");
    vi.stubEnv("MAIN_CACHE_BYPASS_SECRET", "main-only");
    const send = vi.fn().mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", send);

    await notifyCourseContent(["site:abc", "course:abc"]);

    expect(send).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        headers: expect.objectContaining({ "x-vercel-protection-bypass": "main-only" }),
      }),
    );

    expect(send).toHaveBeenCalledWith(
      new URL("https://sites.zoonk.app/api/cache/tags"),
      expect.objectContaining({
        headers: {
          "content-type": "application/json",
          "x-app-cache-secret": "test-secret",
          "x-vercel-trusted-oidc-idp-token": "provider-token",
        },
      }),
    );

    // People's own addresses show their companies, never a course.
    expect(send).toHaveBeenCalledWith(
      new URL("https://people.zoonk.me/api/cache/tags"),
      expect.objectContaining({ body: JSON.stringify({ tags: ["site:abc"] }) }),
    );
  });

  it("tells the schools app about a corrected lesson, so a class doesn't open the old one", async () => {
    vi.stubEnv("ZOONK_APP", "admin");
    vi.stubEnv("SCHOOLS_APP_URL", "https://schools.zoonk.com");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);

    await notifyCourseContent([getLibraryLessonCacheTag("lesson")]);

    expect(fetch).toHaveBeenCalledWith(
      new URL("https://schools.zoonk.com/api/cache/tags"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("tells the teams app about a corrected lesson, so a team doesn't open the old one", async () => {
    vi.stubEnv("ZOONK_APP", "admin");
    vi.stubEnv("TEAMS_APP_URL", "https://teams.zoonk.com");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);

    await notifyCourseContent([getLibraryLessonCacheTag("lesson")]);

    expect(fetch).toHaveBeenCalledWith(
      new URL("https://teams.zoonk.com/api/cache/tags"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("tells Main about a direct API outline write once the response is sent", async () => {
    vi.stubEnv("ZOONK_APP", "api");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetch);
    const flush = runDeferredWork();
    const [course, chapter] = await Promise.all([courseFixture(), libraryChapterFixture()]);

    await attachChapterToCourse({
      chapterId: chapter.id,
      courseId: course.id,
      level: "beginner",
      position: 0,
    });

    expect(fetch).not.toHaveBeenCalled();

    await flush();

    expect(fetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        body: JSON.stringify({ tags: [`course-curriculum:${course.id}`] }),
        headers: expect.objectContaining({ "x-app-cache-secret": "test-secret" }),
        method: "POST",
      }),
    );
  });

  it("tells Main about a course Admin renamed, once the new title is saved", async () => {
    vi.stubEnv("ZOONK_APP", "admin");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");

    const [organization, admin] = await Promise.all([
      organizationFixture({ kind: "brand" }),
      userFixture({ role: "admin" }),
    ]);

    const course = await courseFixture({ isPublished: true, organizationId: organization.id });
    const titles: string[] = [];

    const fetch = vi.fn().mockImplementation(async () => {
      const stored = foundRow(await db.query.courses.findFirst({ where: { id: course.id } }));
      titles.push(stored.title);
      return new Response(null, { status: 200 });
    });

    mockAdminSession(admin.id);
    const key = await passkeyFixture(admin.id);
    vi.stubGlobal("fetch", fetch);
    const flush = runDeferredWork();

    await expect(
      withApproval(key, (approval) =>
        renameCourseForAdmin({ approval, courseId: course.id, slug: "renamed", title: "Renamed" }),
      ),
    ).resolves.toMatchObject({ status: "renamed" });

    await flush();

    expect(titles).toStrictEqual(["Renamed"]);

    expect(sentTags(fetch)).toStrictEqual([
      {
        tags: [
          getCourseCacheTag(course.id),
          COURSE_LIST_CACHE_TAG,
          getCourseRouteCacheTag({ brandSlug: organization.slug, courseSlug: course.slug }),
          getCourseRouteCacheTag({ brandSlug: organization.slug, courseSlug: "renamed" }),
        ],
      },
    ]);
  });

  it("pulls a lesson for its fix while Main is unreachable, and tries the notice afterwards", async () => {
    vi.stubEnv("ZOONK_APP", "api");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    const fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetch);
    const flush = runDeferredWork();
    const lesson = await libraryLessonFixture({ contentStatus: "completed" });

    await expect(pullLessonForFix(lesson.id)).resolves.toBe(true);
    expect(fetch).not.toHaveBeenCalled();

    await expect(flush()).rejects.toThrow("fetch failed");
    expect(sentTags(fetch)).toStrictEqual([{ tags: [getLibraryLessonCacheTag(lesson.id)] }]);

    await expect(pullLessonForFix(lesson.id)).resolves.toBe(false);
  });

  it.each([
    getLibraryLessonCacheTag("lesson"),
    getExamCacheTag("exam"),
    getExamBlueprintCacheTag("blueprint"),
  ])("refuses to expire %s in only the writing app's cache", (tag) => {
    expect(() => revalidateCacheTags(["goals:learner", tag])).toThrow("revalidateCourseContent");
  });

  it.each(["main"])("does not send from %s", async (app) => {
    vi.stubEnv("ZOONK_APP", app);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const [course, chapter] = await Promise.all([courseFixture(), libraryChapterFixture()]);

    const result = await collectCourseContentTags(() =>
      attachChapterToCourse({
        chapterId: chapter.id,
        courseId: course.id,
        level: "beginner",
        position: 0,
      }),
    );

    expect(result.tags).toStrictEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns a committed write's tags so delivery retries without repeating the write", async () => {
    vi.stubEnv("ZOONK_APP", "api");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");

    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(new Response(null, { status: 200 }));

    vi.stubGlobal("fetch", fetch);
    const [course, chapter] = await Promise.all([courseFixture(), libraryChapterFixture()]);

    const written = await collectCourseContentTags(async () => {
      const placement = await attachChapterToCourse({
        chapterId: chapter.id,
        courseId: course.id,
        level: "beginner",
        position: 0,
      });

      await attachChapterToCourse({
        chapterId: chapter.id,
        courseId: course.id,
        level: "beginner",
        position: 0,
      });

      return placement;
    });

    expect(written).toMatchObject({
      tags: [`course-curriculum:${course.id}`],
      value: { courseId: course.id },
    });

    expect(fetch).not.toHaveBeenCalled();
    await expect(notifyCourseContent(written.tags)).rejects.toThrow("offline");

    await notifyCourseContent(written.tags);

    await expect(
      db.$count(tables.courseChapters, eq(tables.courseChapters.courseId, course.id)),
    ).resolves.toBe(1);

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not invalidate an already-completed claim", async () => {
    const course = await courseFixture({ outlineStatus: "completed" });
    vi.stubEnv("ZOONK_APP", "api");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);

    await expect(
      collectCourseContentTags(() =>
        claimLibraryGeneration({
          id: course.id,
          target: "courseOutline",
          workflowRunId: "fresh-run",
        }),
      ),
    ).resolves.toStrictEqual({ tags: [], value: "completed" });

    expect(fetch).not.toHaveBeenCalled();
  });

  it("waits through a slow Main startup and sends the preview bypass", async () => {
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    vi.stubEnv("MAIN_CACHE_BYPASS_SECRET", "preview-bypass");
    vi.useFakeTimers();
    // AbortSignal's native timer does not follow Vitest's clock.
    vi.spyOn(AbortSignal, "timeout").mockImplementation((delay) => {
      const controller = new AbortController();
      setTimeout(() => controller.abort(), delay);
      return controller.signal;
    });

    const fetch = vi.fn().mockImplementation(async (_url, init: RequestInit) => {
      await new Promise<void>((resolve, reject) => {
        setTimeout(resolve, 2500);

        init.signal?.addEventListener("abort", () => reject(new Error("Notification timed out")), {
          once: true,
        });
      });

      return new Response(null, { status: 200 });
    });

    vi.stubGlobal("fetch", fetch);
    const notified = notifyCourseContent(["course:test"]);

    await vi.advanceTimersByTimeAsync(2500);

    await expect(notified).resolves.toBeUndefined();

    expect(fetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        headers: expect.objectContaining({ "x-vercel-protection-bypass": "preview-bypass" }),
      }),
    );
  });

  it.each([503])("rejects Main's HTTP %s instead of completing delivery", async (status) => {
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status })));

    await expect(notifyCourseContent(["course:test"])).rejects.toThrow(
      `Main cache notification returned ${status}`,
    );
  });
});
