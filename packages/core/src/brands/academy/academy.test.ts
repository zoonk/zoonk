import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { describe, expect, it } from "vitest";
import { getAcademy, getAcademyCourse } from "./get-academy";
import { placeCourse } from "./place-course";

async function academyFixture() {
  const { organization, product } = await brandSiteFixture();
  const organizationId = organization.id;
  const place = { language: "en", organizationId } satisfies Filter<"brandPages">;

  const add = async (titles: readonly string[]) => {
    for (const title of titles) {
      // oxlint-disable-next-line no-await-in-loop -- Each goes after the one before it.
      const course = await courseFixture({ organizationId, slug: title, title });

      // oxlint-disable-next-line no-await-in-loop -- Each goes after the one before it.
      await db.transaction((tx) =>
        placeCourse(tx, { ...course, organizationId, productId: product.id }),
      );
    }
  };

  const show = async () => {
    const { courses } = await getAcademy(place);
    return courses.map(({ title }) => title);
  };

  return { add, place, product, show };
}

describe("the courses on a company's page", () => {
  it("takes a product's courses off with it and brings them back, but never one the company hid", async () => {
    const { add, place, product, show } = await academyFixture();

    await add(["Arrive dry", "Climb the hill"]);

    await db
      .update(tables.academyCourses)
      .set({ hiddenAt: new Date() })
      .where(
        matching.academyCourses({
          course: { organizationId: place.organizationId, title: "Climb the hill" },
        }),
      );

    await db
      .update(tables.products)
      .set({ archivedAt: new Date() })
      .where(eq(tables.products.id, product.id));

    await expect(show()).resolves.toStrictEqual([]);

    await db
      .update(tables.products)
      .set({ archivedAt: null })
      .where(eq(tables.products.id, product.id));

    await expect(show()).resolves.toStrictEqual(["Arrive dry"]);
  });

  it("follows the main language's order and pictures in every other language", async () => {
    const { add, place, show } = await academyFixture();

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, place.organizationId));

    await add(["Arrive dry", "Climb the hill"]);

    const originals = await db.query.academyCourses.findMany({
      orderBy: { position: "asc" },
      where: { course: { organizationId: place.organizationId } },
      with: { course: true },
    });

    await db
      .update(tables.courses)
      .set({ imageUrl: "https://example.com/chain.webp" })
      .where(eq(tables.courses.id, originals[1]?.courseId ?? ""));

    await Promise.all(
      originals.map(async ({ course, courseId, position }) => {
        const translated = foundRow(
          await db
            .insert(tables.courses)
            .values({
              language: "pt",
              normalizedTitle: `pt ${position}`,
              organizationId: place.organizationId,
              slug: `${course.slug}-pt`,
              title: `PT ${course.title}`,
            })
            .returning(),
        );

        await db
          .insert(tables.academyCourses)
          .values({ courseId: translated.id, language: "pt", originalId: courseId });
      }),
    );

    await db
      .update(tables.academyCourses)
      .set({ position: 9 })
      .where(eq(tables.academyCourses.courseId, originals[0]?.courseId ?? ""));

    await expect(show()).resolves.toStrictEqual(["Climb the hill", "Arrive dry"]);

    const translated = await getAcademy({ ...place, language: "pt" });

    expect(translated.courses).toMatchObject([
      { imageUrl: "https://example.com/chain.webp", title: "PT Climb the hill" },
      { imageUrl: null, title: "PT Arrive dry" },
    ]);
  });

  it("opens a course at its address in any language, until it leaves the page", async () => {
    const { add, place, product } = await academyFixture();
    await add(["Arrive dry"]);

    const { course } = foundRow(
      await db.query.academyCourses.findFirst({
        where: { course: { organizationId: place.organizationId } },
        with: { course: true },
      }),
    );

    const translated = foundRow(
      await db
        .insert(tables.courses)
        .values({
          language: "pt",
          normalizedTitle: "chegue seco",
          organizationId: place.organizationId,
          slug: "chegue-seco",
          title: "Chegue seco",
        })
        .returning(),
    );

    await db
      .insert(tables.academyCourses)
      .values({ courseId: translated.id, language: "pt", originalId: course.id });

    const offer = (languages: string[]) =>
      db
        .update(tables.brandSites)
        .set({ languages })
        .where(eq(tables.brandSites.organizationId, place.organizationId))
        .returning()
        .then(foundRow);

    const open = (language: string, slug = course.slug) =>
      getAcademyCourse({ ...place, language, slug });

    await offer(["en", "pt"]);

    // A poster printed in one language, read by someone whose phone is in another.
    await expect(open("pt")).resolves.toMatchObject({
      id: translated.id,
      slugs: { en: course.slug, pt: "chegue-seco" },
    });

    await expect(open("fr", "chegue-seco")).resolves.toMatchObject({ language: "pt" });

    // The company turned a language off: its page never sends anyone there.
    await offer(["en"]);

    await expect(open("pt", "chegue-seco")).resolves.toMatchObject({
      id: course.id,
      slugs: { en: course.slug },
    });

    await offer(["fr"]);

    await expect(open("en")).resolves.toBeNull();

    await offer(["en", "pt"]);

    const both = () => Promise.all([open("en"), open("pt")]);

    const setHidden = (hiddenAt: Date | null) =>
      db
        .update(tables.academyCourses)
        .set({ hiddenAt })
        .where(eq(tables.academyCourses.courseId, course.id));

    const setArchived = (archivedAt: Date | null) =>
      db.update(tables.products).set({ archivedAt }).where(eq(tables.products.id, product.id));

    await setHidden(new Date());

    await expect(both()).resolves.toStrictEqual([null, null]);

    await setHidden(null);
    await setArchived(new Date());

    await expect(both()).resolves.toStrictEqual([null, null]);

    await setArchived(null);

    await db
      .update(tables.courses)
      .set({ archivedAt: new Date() })
      .where(eq(tables.courses.id, course.id));

    await expect(open("en")).resolves.toBeNull();
  });
});
