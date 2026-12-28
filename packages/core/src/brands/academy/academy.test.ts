import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { getAcademy, getAcademyCourse } from "./get-academy";
import { type ClaimedAcademy, type ClaimedCourse } from "./keep-academy-claims";
import { openAcademy, saveAcademyGroup } from "./save-academy";

const PROVENANCE = generatedProvenance({ generatedAt: new Date("2026-12-24T00:00:00Z") });

/** A page the company took down since. */
const SOURCE_ID = randomUUID();

function draft(title: string, product: string): ClaimedCourse {
  return {
    lessons: [
      { does: null, title: `Start ${title}` },
      {
        does: { part: "Logs the ride", quote: "Logs every ride", sourceId: SOURCE_ID },
        title: `Finish ${title}`,
      },
    ],
    line: `${title} in one line.`,
    picture: "a bike chain",
    product,
    question: null,
    title,
  };
}

type HowTo = ClaimedAcademy["howTo"];

async function academyFixture() {
  const { organization, product } = await brandSiteFixture();
  const organizationId = organization.id;
  const place = { language: "en", organizationId } satisfies Filter<"brandPages">;

  /** Saves the last group first, since groups finish their checks in any order. */
  const add = async ({
    howTo = [],
    ideas,
    promise = "",
  }: {
    howTo?: HowTo;
    ideas: readonly string[];
    promise?: string;
  }) => {
    const provenance = { ...PROVENANCE, runId: randomUUID() };

    const academy = {
      example: "",
      howTo,
      ideas: ideas.map((title) => draft(title, product.name)),
      promise,
    };

    const products = new Map([[product.name, product.id]]);

    const groups = await db.transaction((tx) => openAcademy(tx, { ...place, academy, products }));

    const save = async (group: (typeof groups)[number]) =>
      db.transaction((tx) => saveAcademyGroup(tx, { ...place, group, products, provenance }));

    const pictures: string[][] = [];

    for (const group of groups.toReversed()) {
      // oxlint-disable-next-line no-await-in-loop -- The order they finish in is what's tested.
      await save(group);
      // A step that ran again after it saved.
      // oxlint-disable-next-line no-await-in-loop -- The order they finish in is what's tested.
      const saved = await save(group);
      pictures.unshift(saved.map((course) => course.courseId));
    }

    return pictures;
  };

  const show = async () => {
    const { courses } = await getAcademy(place);

    const titlesOf = (wanted: "howTo" | "idea") =>
      courses.filter(({ kind }) => kind === wanted).map(({ title }) => title);

    return { howTo: titlesOf("howTo"), ideas: titlesOf("idea") };
  };

  return { add, name: product.name, place, product, show };
}

describe("a company's academy", () => {
  it("shows what customers want to do in the writer's order, then how to use what they have", async () => {
    const { add, name, place } = await academyFixture();
    const ideas = Array.from({ length: 8 }, (_, index) => `Idea ${index + 1}`);
    const howTo = ["First ride", "Long ride", "Group ride"];

    await add({
      howTo: [{ courses: howTo.map((title) => draft(title, name)), product: name }],
      ideas,
    });

    const { courses } = await getAcademy(place);

    expect(courses.map(({ title }) => title)).toStrictEqual([...ideas, ...howTo]);

    await expect(
      db.query.organizations.findFirst({ where: { id: place.organizationId } }),
    ).resolves.toMatchObject({ topicsOwedAt: expect.any(Date) });
  });

  it("keeps the course that leads and the company's order when another website adds courses", async () => {
    const { add, show } = await academyFixture();
    await add({ ideas: ["Arrive dry"] });
    await add({ ideas: ["Brake in the rain", "Rent out bikes"] });

    await expect(show()).resolves.toMatchObject({
      ideas: ["Arrive dry", "Brake in the rain", "Rent out bikes"],
    });
  });

  it("takes a product's courses off with it and brings them back, but never one the company hid", async () => {
    const { add, place, product, show } = await academyFixture();

    await add({ ideas: ["Arrive dry", "Climb the hill"] });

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

    await expect(show()).resolves.toStrictEqual({ howTo: [], ideas: [] });

    await db
      .update(tables.products)
      .set({ archivedAt: null })
      .where(eq(tables.products.id, product.id));

    await expect(show()).resolves.toMatchObject({ ideas: ["Arrive dry"] });
  });

  it("follows the main language's order and pictures in every other language", async () => {
    const { add, place, show } = await academyFixture();

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, place.organizationId));

    await add({ ideas: ["Arrive dry", "Climb the hill"] });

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
      originals.map(async ({ course, courseId, line, plan, position }) => {
        const translated = foundRow(
          await db
            .insert(tables.courses)
            .values({
              description: line,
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
          .values({ courseId: translated.id, language: "pt", line, originalId: courseId, plan });
      }),
    );

    await db
      .update(tables.academyCourses)
      .set({ position: 9 })
      .where(eq(tables.academyCourses.courseId, originals[0]?.courseId ?? ""));

    await expect(show()).resolves.toMatchObject({ ideas: ["Climb the hill", "Arrive dry"] });

    const translated = await getAcademy({ ...place, language: "pt" });

    expect(translated.courses).toMatchObject([
      { imageUrl: "https://example.com/chain.webp", title: "PT Climb the hill" },
      { imageUrl: null, title: "PT Arrive dry" },
    ]);
  });

  it("draws pictures for courses shown as cards, and none for a numbered list", async () => {
    const { add, name } = await academyFixture();

    const pictures = await add({
      howTo: [
        {
          courses: ["First ride", "Long ride", "Group ride"].map((title) => draft(title, name)),
          product: name,
        },
      ],
      ideas: ["Arrive dry"],
    });

    expect(pictures.map((courses) => courses.length)).toStrictEqual([1, 0]);
  });

  it("says what the page teaches by now in every language, and never over the company's words", async () => {
    const { add, place } = await academyFixture();
    const { organizationId } = place;

    const readLine = (language = "en") =>
      db.query.brandPages
        .findFirst({ where: { language, organizationId } })
        .then((page) => page?.line);

    await db.insert(tables.brandPages).values([
      { example: "", language: "pt", line: "Bicicletas.", organizationId },
      { editedAt: new Date(), example: "", language: "es", line: "Nuestras.", organizationId },
    ]);

    await add({ ideas: ["Arrive dry"], promise: "Bikes for town." });

    await expect(readLine()).resolves.toBe("Bikes for town.");
    // Written again from the new one.
    await expect(readLine("pt")).resolves.toBeNull();
    await expect(readLine("es")).resolves.toBe("Nuestras.");

    await add({ ideas: ["Rent out bikes"], promise: "Bikes for town and for shops." });

    await expect(readLine()).resolves.toBe("Bikes for town and for shops.");

    await db
      .update(tables.brandPages)
      .set({ editedAt: new Date(), line: "Ours." })
      .where(matching.brandPages(place));

    await add({ ideas: ["Ride with a class"], promise: "Bikes for schools." });

    await expect(readLine()).resolves.toBe("Ours.");
  });

  it("opens a course at its address in any language, until it leaves the page", async () => {
    const { add, place, product } = await academyFixture();
    await add({ ideas: ["Arrive dry"] });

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
      .values({
        courseId: translated.id,
        language: "pt",
        line: "",
        originalId: course.id,
        plan: [],
      });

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
