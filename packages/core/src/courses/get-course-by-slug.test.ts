import { AsyncLocalStorage } from "node:async_hooks";
import * as database from "@zoonk/db";
import { db, eq, tables } from "@zoonk/db";
import { courseCategoryFixture, courseFixture } from "@zoonk/testing/fixtures/courses";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { describe, expect, it, vi } from "vitest";
import { passkeyFixture } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { type CachedRead, compileCachedModule } from "../_test-utils/compiled-cache";
import { mockAdminSession } from "../_test-utils/mock-session";
import { withApproval } from "../_test-utils/staff-approval";
import { revalidateCourseContent } from "../cache/revalidate-course-content";
import * as courseTags from "../cache/tags";
import { getCourseCacheTag, getCourseRouteCacheTag } from "../cache/tags";
import * as defaultScript from "../language/reading-script/in-default-script";
import { finishCourseOutline } from "../library/curriculum/course-outline-state";
import * as routeParams from "../navigation/decode-route-param";
import * as savedSubjects from "./_utils/saved-subjects";
import { getCourse } from "./get-course-by-slug";
import { renameCourseForAdmin } from "./rename-course";

type CacheEntry = { result: Promise<unknown>; tags: Set<string> };

/** A cache stand-in whose entries pass their tags to the scopes that read them. */
async function courseCachePlatform() {
  const sharedEntries = new Map<string, CacheEntry>();
  const requestEntries = new Map<string, CacheEntry>();
  const activeTags = new AsyncLocalStorage<Set<string>>();

  function cache(kind: string, id: string, _boundArgs: number, read: CachedRead, args: unknown[]) {
    const entries = kind === "private" ? requestEntries : sharedEntries;
    const key = JSON.stringify([id, args]);
    const tags = new Set<string>();

    const entry = entries.get(key) ?? {
      result: Promise.resolve().then(() => activeTags.run(tags, () => read(...args))),
      tags,
    };

    entries.set(key, entry);

    return entry.result.then((result) => {
      entry.tags.forEach((tag) => activeTags.getStore()?.add(tag));
      return result;
    });
  }

  vi.mocked(cacheTag).mockImplementation((...tags) => {
    tags.forEach((tag) => activeTags.getStore()?.add(tag));
  });

  vi.mocked(revalidateTag).mockImplementation((tag) => {
    [sharedEntries, requestEntries].forEach((entries) => {
      entries.forEach((entry, key) => {
        if (entry.tags.has(tag)) {
          entries.delete(key);
        }
      });
    });
  });

  const compiled = await compileCachedModule({
    cache,
    imports: {
      "../cache/tags": courseTags,
      "../language/reading-script/in-default-script": defaultScript,
      "../navigation/decode-route-param": routeParams,
      "./_utils/saved-subjects": savedSubjects,
      "@zoonk/db": database,
      "next/cache": { cacheLife, cacheTag },
    },
    source: new URL("get-course-by-slug.ts", import.meta.url),
  });

  return {
    getCourse: compiled.getCourse as typeof getCourse,
    nextRequest: () => requestEntries.clear(),
  };
}

describe(getCourse, () => {
  it("returns a published brand course with its organization and categories", async () => {
    const organization = await organizationFixture({ kind: "brand" });

    const course = await courseFixture({
      isPublished: true,
      language: "en",
      organizationId: organization.id,
    });

    await Promise.all([
      courseCategoryFixture({ category: "tech", courseId: course.id }),
      courseCategoryFixture({ category: "science", courseId: course.id }),
    ]);

    const result = await getCourse({ brandSlug: organization.slug, courseSlug: course.slug });

    expect(result).toBeDefined();
    expect(result?.id).toBe(course.id);
    expect(result?.title).toBe(course.title);
    expect(result?.description).toBe(course.description);
    expect(result?.organization?.name).toBe(organization.name);
    expect(result?.organization?.slug).toBe(organization.slug);
    expect(result?.categories).toHaveLength(2);

    expect(result?.categories.map((item) => item.category)).toStrictEqual(
      expect.arrayContaining(["tech", "science"]),
    );

    expect(cacheTag).toHaveBeenCalledWith(
      getCourseRouteCacheTag({ brandSlug: organization.slug, courseSlug: course.slug }),
    );

    expect(cacheTag).toHaveBeenCalledWith(getCourseCacheTag(course.id));
  });

  it("normalizes an encoded Unicode slug before reading and caching the route", async () => {
    const organization = await organizationFixture({ kind: "brand" });

    const course = await courseFixture({
      isPublished: true,
      language: "pt-BR",
      organizationId: organization.id,
      slug: `japones-${crypto.randomUUID()}-日本語`,
    });

    const result = await getCourse({
      brandSlug: organization.slug,
      courseSlug: encodeURIComponent(course.slug),
    });

    expect(result?.id).toBe(course.id);

    expect(cacheTag).toHaveBeenCalledWith(
      getCourseRouteCacheTag({ brandSlug: organization.slug, courseSlug: course.slug }),
    );
  });

  it("keeps malformed route segments as not-found inputs", async () => {
    const organization = await organizationFixture({ kind: "brand" });

    await expect(
      getCourse({ brandSlug: organization.slug, courseSlug: "%broken" }),
    ).resolves.toBeUndefined();

    expect(cacheTag).toHaveBeenCalledWith(
      getCourseRouteCacheTag({ brandSlug: organization.slug, courseSlug: "%broken" }),
    );
  });

  it("returns null when the course is private", async () => {
    const organization = await organizationFixture({ kind: "brand" });

    const course = await courseFixture({
      isPublished: true,
      organizationId: organization.id,
      visibility: "private",
    });

    const result = await getCourse({ brandSlug: organization.slug, courseSlug: course.slug });

    expect(result).toBeUndefined();
  });

  it("returns null when the brand slug does not match", async () => {
    const [courseOrganization, requestedOrganization] = await Promise.all([
      organizationFixture({ kind: "brand" }),
      organizationFixture({ kind: "brand" }),
    ]);

    const course = await courseFixture({
      isPublished: true,
      organizationId: courseOrganization.id,
    });

    const result = await getCourse({
      brandSlug: requestedOrganization.slug,
      courseSlug: course.slug,
    });

    expect(result).toBeUndefined();
  });
});

describe("the complete course route cache", () => {
  it.each(["legacy slug % value", "x".repeat(300)])(
    "expires a legacy route's cached address on rename: %s",
    async (legacySlug) => {
      const platform = await courseCachePlatform();

      const [organization, admin] = await Promise.all([
        organizationFixture({ kind: "brand" }),
        userFixture({ role: "admin" }),
      ]);

      const course = await courseFixture({
        isPublished: true,
        organizationId: organization.id,
        slug: legacySlug,
      });

      mockAdminSession(admin.id);
      const key = await passkeyFixture(admin.id);

      const params = { brandSlug: organization.slug, courseSlug: course.slug };
      const tag = getCourseRouteCacheTag(params);

      await expect(platform.getCourse(params)).resolves.toMatchObject({ id: course.id });
      expect(cacheTag).toHaveBeenCalledWith(tag);

      await expect(
        withApproval(key, (approval) =>
          renameCourseForAdmin({
            approval,
            courseId: course.id,
            slug: course.slug,
            title: "Legacy title",
          }),
        ),
      ).resolves.toMatchObject({ slug: legacySlug, status: "renamed" });

      await expect(platform.getCourse(params)).resolves.toMatchObject({ title: "Legacy title" });

      await expect(
        withApproval(key, (approval) =>
          renameCourseForAdmin({
            approval,
            courseId: course.id,
            slug: "compatible-address",
            title: "Renamed",
          }),
        ),
      ).resolves.toMatchObject({ status: "renamed" });

      expect(revalidateTag).toHaveBeenCalledWith(tag, { expire: 0 });
      await expect(platform.getCourse(params)).resolves.toBeUndefined();

      await expect(
        platform.getCourse({ ...params, courseSlug: "compatible-address" }),
      ).resolves.toMatchObject({ id: course.id, title: "Renamed" });
    },
  );

  it("shares one normalized read across requests until a write expires its tags", async () => {
    const platform = await courseCachePlatform();
    const organization = await organizationFixture({ kind: "brand" });

    const course = await courseFixture({
      isPublished: true,
      organizationId: organization.id,
      slug: `course-${crypto.randomUUID()}-日本語`,
    });

    const params = { brandSlug: organization.slug, courseSlug: course.slug };
    const first = await platform.getCourse(params);

    expect(first?.id).toBe(course.id);

    await db.insert(tables.courseCategories).values({ category: "languages", courseId: course.id });

    await db
      .update(tables.courses)
      .set({ title: "Updated elsewhere" })
      .where(eq(tables.courses.id, course.id));

    platform.nextRequest();

    const encoded = await platform.getCourse({
      ...params,
      courseSlug: encodeURIComponent(course.slug),
    });

    expect(encoded?.title).toBe(first?.title);
    expect(encoded?.categories).toStrictEqual(first?.categories);

    revalidateCourseContent([getCourseCacheTag(course.id)]);

    const edited = await platform.getCourse(params);

    expect(edited?.title).toBe("Updated elsewhere");
    expect(edited?.categories.map((item) => item.category)).toStrictEqual(["languages"]);

    await db
      .update(tables.courses)
      .set({ slug: `${course.slug}-renamed` })
      .where(eq(tables.courses.id, course.id));

    revalidateCourseContent([getCourseRouteCacheTag(params)]);

    await expect(platform.getCourse(params)).resolves.toBeUndefined();

    await expect(
      platform.getCourse({ ...params, courseSlug: `${course.slug}-renamed` }),
    ).resolves.toMatchObject({ id: course.id });
  });

  it("expires a cached route miss when the real outline mutation publishes the course", async () => {
    const platform = await courseCachePlatform();
    const organization = await organizationFixture({ kind: "brand" });
    const workflowRunId = `run-${crypto.randomUUID()}`;

    const course = await courseFixture({
      isPublished: false,
      organizationId: organization.id,
      outlineRunId: workflowRunId,
      outlineStatus: "running",
    });

    const params = { brandSlug: organization.slug, courseSlug: course.slug };

    await expect(platform.getCourse(params)).resolves.toBeUndefined();

    await finishCourseOutline({ courseId: course.id, status: "completed", workflowRunId });

    expect(revalidateTag).toHaveBeenCalledWith(getCourseRouteCacheTag(params), { expire: 0 });
    await expect(platform.getCourse(params)).resolves.toMatchObject({ id: course.id });

    platform.nextRequest();

    await expect(platform.getCourse(params)).resolves.toMatchObject({ id: course.id });

    await db
      .update(tables.courses)
      .set({ title: "Changed in this app" })
      .where(eq(tables.courses.id, course.id));

    revalidateCourseContent([getCourseCacheTag(course.id)]);

    await expect(platform.getCourse(params)).resolves.toMatchObject({
      title: "Changed in this app",
    });
  });
});
