import { type Filter, db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { describe, expect, it } from "vitest";
import { findCompanyCourse, listCompanyCourses } from "./company-courses";
import { listLessonWords } from "./list-lesson-words";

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

describe(listLessonWords, () => {
  it("says what each lesson on the page says, and nothing the page doesn't show", async () => {
    const { place, teaches } = await company();
    const { lessons } = await pageCourseFixture({ ...teaches, chapters: 2, title: "Arrive dry" });

    const [written, waiting] = lessons;

    await Promise.all([
      pageCourseFixture({ ...teaches, hiddenAt: new Date(), title: "Climb the hill" }),
      db
        .update(tables.lessons)
        .set({ contentStatus: "pending" })
        .where(eq(tables.lessons.id, waiting?.id ?? "")),
    ]);

    await expect(listLessonWords(place)).resolves.toStrictEqual([
      {
        code: "",
        id: written?.id,
        lines: ["Press the Wall switch.", "The lamp is on.", "Try the switch"],
        words: "press the wall switch lamp is on try",
      },
    ]);
  });
});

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

    await expect(open("pt")).resolves.toMatchObject({
      course: { id: translated.id },
      versions: expect.toSatisfy((versions: { id: string }[]) => versions.length === 2),
    });

    await offer(["en"]);

    await expect(open("pt", translated.slug)).resolves.toMatchObject({
      course: { id: course.id },
      versions: [{ id: course.id }],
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
