import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { brandFixture, brandTopicFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it } from "vitest";
import {
  PROMISED,
  academyCompany,
  academyCourseFixture,
} from "../problems/_test-utils/academy-course";
import { getBrandProfile } from "./get-brand-profile";

const language = "en";

async function zoonkCourse({
  brandTopicId = null,
  organizationId,
  productId,
}: {
  brandTopicId?: string | null;
  organizationId: string;
  productId: string;
}) {
  return courseFixture({
    brandTopicId,
    description: "Everything about it.",
    isPublished: true,
    language,
    organizationId,
    productId,
  });
}

describe(getBrandProfile, () => {
  it("lists a company's ideas by topic, then how to use each product, then Zoonk's own courses", async () => {
    const { brandSlug, course, organizationId, product } = await academyCompany();
    const place = { organizationId, productId: product.id };

    const [topic] = await Promise.all([
      brandTopicFixture({ organizationId, words: { en: "Repairs" } }),
      brandTopicFixture({ organizationId, position: 1, words: { en: "Nothing on it" } }),
      db
        .update(tables.brandPages)
        .set({ line: "Invoices for people who work for themselves." })
        .where(eq(tables.brandPages.organizationId, organizationId)),
      db
        .update(tables.organizations)
        .set({ links: ["https://x.com/harbor"] })
        .where(eq(tables.organizations.id, organizationId)),
    ]);

    await db
      .update(tables.courses)
      .set({ brandTopicId: topic.id })
      .where(eq(tables.courses.id, course.id));

    const [guide, ours] = await Promise.all([
      academyCourseFixture({ ...place, kind: "howTo", title: "Set it up" }),
      zoonkCourse(place),
    ]);

    await expect(getBrandProfile({ brandSlug, language })).resolves.toMatchObject({
      allCourses: [
        {
          byZoonk: false,
          id: course.id,
          isHowTo: false,
          lessonCount: PROMISED.length,
          lessons: PROMISED,
          product: { id: product.id, name: product.name, slug: product.slug },
          topicId: topic.id,
        },
        { byZoonk: false, id: guide.id, isHowTo: true, topicId: null },
        { byZoonk: true, id: ours.id, lessons: [], line: "Everything about it.", topicId: null },
      ],
      hasJobs: false,
      isClaimed: true,
      isVerified: false,
      line: "Invoices for people who work for themselves.",
      links: ["https://x.com/harbor"],
      products: [{ id: product.id, line: "Sends an invoice in a minute." }],
      topics: [{ id: topic.id, name: "Repairs" }],
    });
  });

  it("says nothing of the company's in a language its page isn't in, or no longer is", async () => {
    const { brandSlug, organizationId } = await academyCompany();
    const nothing = { allCourses: [], isClaimed: true, line: null, topics: [] };

    await expect(getBrandProfile({ brandSlug, language: "pt" })).resolves.toMatchObject(nothing);

    await db
      .update(tables.brandSites)
      .set({ languages: ["pt"] })
      .where(eq(tables.brandSites.organizationId, organizationId));

    await expect(getBrandProfile({ brandSlug, language })).resolves.toMatchObject({
      ...nothing,
      products: [{ line: null }],
    });
  });

  it("says a company has jobs only while one is open", async () => {
    const { brandSlug, organizationId } = await academyCompany();

    const opening = { applyUrl: "https://jobs.example/1", organizationId, title: "Welder" };

    await db.insert(tables.brandOpenings).values({ ...opening, slug: "welder", status: "closed" });

    await expect(getBrandProfile({ brandSlug, language })).resolves.toMatchObject({
      hasJobs: false,
    });

    await db.insert(tables.brandOpenings).values({ ...opening, slug: "welder-2", status: "open" });

    await expect(getBrandProfile({ brandSlug, language })).resolves.toMatchObject({
      hasJobs: true,
    });
  });

  it("never shows a private page, and beside a course Zoonk wrote nothing the company made", async () => {
    const [onlyPage, withCourse] = await Promise.all([
      academyCompany({ site: { claimedAt: null } }),
      academyCompany({ site: { claimedAt: null, color: "#c46512" } }),
    ]);

    const topic = await brandTopicFixture({
      organizationId: withCourse.organizationId,
      words: { en: "Repairs" },
    });

    const course = await zoonkCourse({
      brandTopicId: topic.id,
      organizationId: withCourse.organizationId,
      productId: withCourse.product.id,
    });

    await expect(getBrandProfile({ brandSlug: onlyPage.brandSlug, language })).resolves.toBeNull();

    await expect(
      getBrandProfile({ brandSlug: withCourse.brandSlug, language }),
    ).resolves.toMatchObject({
      allCourses: [{ byZoonk: true, id: course.id, topicId: topic.id }],
      color: withCourse.site.color,
      isClaimed: false,
      logo: withCourse.organization.logo,
      topics: [{ name: "Repairs" }],
      url: null,
    });
  });

  it("finds no page taken down, no brand without a course and not Zoonk's own library", async () => {
    const [removed, empty] = await Promise.all([
      brandSiteFixture({ site: { removedAt: new Date() } }),
      brandFixture(),
    ]);

    await Promise.all([
      zoonkCourse({ organizationId: removed.organization.id, productId: removed.product.id }),
      productFixture({ organizationId: empty.id }),
    ]);

    await expect(
      Promise.all(
        [removed.organization.slug, empty.slug, "ai"].map((brandSlug) =>
          getBrandProfile({ brandSlug, language }),
        ),
      ),
    ).resolves.toStrictEqual([null, null, null]);
  });
});
