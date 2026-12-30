import { type Filter, db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { describe, expect, it } from "vitest";
import { findCompanyCourse, listCompanyCourses } from "./company-courses";

async function company() {
  const { organization, product } = await brandSiteFixture({ site: { languages: ["en", "pt"] } });
  const place = { language: "en", organizationId: organization.id } satisfies Filter<"brandPages">;
  const teaches = { organizationId: organization.id, productId: product.id };

  const show = async (language = "en") => {
    const courses = await listCompanyCourses({ ...place, language });
    return courses.map(({ title }) => title);
  };

  const setProductArchived = (archivedAt: Date | null) =>
    db.update(tables.products).set({ archivedAt }).where(eq(tables.products.id, product.id));

  return { place, setProductArchived, show, teaches };
}

describe("the lessons on a company's page", () => {
  it("takes a product's lessons off with it and brings them back, but never one the company hid", async () => {
    const { setProductArchived, show, teaches } = await company();

    await pageCourseFixture({ ...teaches, title: "Arrive dry" });
    await pageCourseFixture({ ...teaches, hiddenAt: new Date(), title: "Climb the hill" });

    await setProductArchived(new Date());

    await expect(show()).resolves.toStrictEqual([]);

    await setProductArchived(null);

    await expect(show()).resolves.toStrictEqual(["Arrive dry"]);
  });

  it("follows the main language's order in every other language, and shows what isn't in it yet", async () => {
    const { show, teaches } = await company();

    const [last, first] = await Promise.all([
      pageCourseFixture({ ...teaches, position: 9, title: "Arrive dry" }),
      pageCourseFixture({ ...teaches, position: 1, title: "Climb the hill" }),
      pageCourseFixture({ ...teaches, position: 5, title: "Fix a flat" }),
    ]);

    await pageCourseFixture({
      ...teaches,
      language: "pt",
      originalId: last.course.id,
      title: "Chegue seco",
    });

    await pageCourseFixture({
      ...teaches,
      language: "pt",
      originalId: first.course.id,
      title: "Suba a ladeira",
    });

    await expect(show()).resolves.toStrictEqual(["Climb the hill", "Fix a flat", "Arrive dry"]);

    await expect(show("pt")).resolves.toStrictEqual([
      "Suba a ladeira",
      "Fix a flat",
      "Chegue seco",
    ]);
  });

  it("opens a lesson at its address in any language, until it leaves the page", async () => {
    const { place, setProductArchived, teaches } = await company();
    const { course } = await pageCourseFixture({ ...teaches, title: "Arrive dry" });

    const { course: translated } = await pageCourseFixture({
      ...teaches,
      language: "pt",
      originalId: course.id,
      title: "Chegue seco",
    });

    const open = (language: string, slug = course.slug) =>
      findCompanyCourse({ ...place, language, slug });

    const both = () => Promise.all([open("en"), open("pt")]);

    const offer = (languages: string[]) =>
      db
        .update(tables.brandSites)
        .set({ languages })
        .where(eq(tables.brandSites.organizationId, place.organizationId));

    // A poster printed in one language, read by someone whose phone is in another.
    await expect(open("pt")).resolves.toStrictEqual({
      course: expect.objectContaining({ id: translated.id }),
      slugs: { en: course.slug, pt: translated.slug },
    });

    // The company turned a language off: its page never sends anyone there.
    await offer(["en"]);

    await expect(open("pt", translated.slug)).resolves.toStrictEqual({
      course: expect.objectContaining({ id: course.id }),
      slugs: { en: course.slug },
    });

    await offer(["fr"]);

    await expect(open("en")).resolves.toBeNull();

    await offer(["en", "pt"]);
    await setProductArchived(new Date());

    await expect(both()).resolves.toStrictEqual([null, null]);

    await setProductArchived(null);

    await db
      .update(tables.courses)
      .set({ archivedAt: new Date() })
      .where(eq(tables.courses.id, course.id));

    await expect(open("en")).resolves.toBeNull();
  });
});
