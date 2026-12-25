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

type Shelves = ClaimedAcademy["shelves"];
type HowTo = ClaimedAcademy["howTo"];

async function academyFixture() {
  const { organization, product } = await brandSiteFixture();
  const organizationId = organization.id;
  const place = { language: "en", organizationId } satisfies Filter<"brandPages">;

  /** Saves the last group first, since groups finish their checks in any order. */
  const add = async ({
    howTo = [],
    promise = "",
    shelves,
  }: {
    howTo?: HowTo;
    promise?: string;
    shelves: Shelves;
  }) => {
    const provenance = { ...PROVENANCE, runId: randomUUID() };
    const academy = { example: "", howTo, promise, shelves };
    const groups = await db.transaction((tx) => openAcademy(tx, { ...place, academy }));
    const products = new Map([[product.name, product.id]]);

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
    const { firstCourses, shelves } = await getAcademy(place);

    return {
      firstCourses: firstCourses.map(({ title }) => title),
      shelves: shelves.map(({ courses, guides, title }) => ({
        courses: courses.map((course) => course.title),
        guides: guides.map((guide) => guide.courses.map((course) => course.title)),
        title,
      })),
    };
  };

  return { add, name: product.name, place, product, show };
}

describe("a company's academy", () => {
  it("shows each kind of customer their courses, then how to use what they have", async () => {
    const { add, name, place, show } = await academyFixture();

    await add({
      howTo: [
        {
          courses: ["First ride", "Long ride", "Group ride"].map((title) => draft(title, name)),
          product: name,
          shelf: "Riders",
        },
      ],
      shelves: [
        { courses: [draft("Arrive dry", name), draft("Climb the hill", name)], for: "Riders" },
        { courses: [draft("Rent out bikes", name)], for: "Shops" },
      ],
    });

    await expect(show()).resolves.toStrictEqual({
      firstCourses: [],
      shelves: [
        {
          courses: ["Arrive dry", "Climb the hill"],
          guides: [["First ride", "Long ride", "Group ride"]],
          title: "Riders",
        },
        { courses: ["Rent out bikes"], guides: [], title: "Shops" },
      ],
    });

    const { courses } = await getAcademy(place);

    expect(courses.map(({ title }) => title)).toStrictEqual([
      "Arrive dry",
      "Climb the hill",
      "First ride",
      "Long ride",
      "Group ride",
      "Rent out bikes",
    ]);
  });

  it("puts a few first courses together instead of in a list of one", async () => {
    const { add, name, show } = await academyFixture();

    await add({
      howTo: [{ courses: [draft("First ride", name)], product: name, shelf: "Riders" }],
      shelves: [{ courses: [draft("Arrive dry", name)], for: "Riders" }],
    });

    await expect(show()).resolves.toStrictEqual({
      firstCourses: ["First ride"],
      shelves: [{ courses: ["Arrive dry"], guides: [], title: "Riders" }],
    });
  });

  it("keeps the course that leads and the company's order when another website adds courses", async () => {
    const { add, name, show } = await academyFixture();

    await add({ shelves: [{ courses: [draft("Arrive dry", name)], for: "Riders" }] });

    await add({
      shelves: [
        { courses: [draft("Brake in the rain", name)], for: "riders" },
        { courses: [draft("Rent out bikes", name)], for: "Shops" },
      ],
    });

    await expect(show()).resolves.toMatchObject({
      shelves: [
        { courses: ["Arrive dry", "Brake in the rain"], title: "Riders" },
        { courses: ["Rent out bikes"], title: "Shops" },
      ],
    });
  });

  it("takes a product's courses off with it and brings them back, but never one the company hid", async () => {
    const { add, name, place, product, show } = await academyFixture();

    await add({
      shelves: [
        { courses: [draft("Arrive dry", name), draft("Climb the hill", name)], for: "Riders" },
      ],
    });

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

    await expect(show()).resolves.toStrictEqual({ firstCourses: [], shelves: [] });

    await db
      .update(tables.products)
      .set({ archivedAt: null })
      .where(eq(tables.products.id, product.id));

    await expect(show()).resolves.toMatchObject({
      shelves: [{ courses: ["Arrive dry"], title: "Riders" }],
    });
  });

  it("follows the main language's order and pictures in every other language", async () => {
    const { add, name, place, show } = await academyFixture();

    await db
      .update(tables.brandSites)
      .set({ languages: ["en", "pt"] })
      .where(eq(tables.brandSites.organizationId, place.organizationId));

    await add({
      shelves: [
        { courses: [draft("Arrive dry", name), draft("Climb the hill", name)], for: "Riders" },
      ],
    });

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

    await expect(show()).resolves.toMatchObject({
      shelves: [{ courses: ["Climb the hill", "Arrive dry"] }],
    });

    const translated = await getAcademy({ ...place, language: "pt" });

    expect(translated.shelves[0]?.courses).toMatchObject([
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
          shelf: "Riders",
        },
      ],
      shelves: [{ courses: [draft("Arrive dry", name)], for: "Riders" }],
    });

    expect(pictures.map((courses) => courses.length)).toStrictEqual([1, 0]);
  });

  it("changes the line for new customers only, and never one the company wrote", async () => {
    const { add, name, place } = await academyFixture();

    const readLine = () =>
      db.query.brandPages.findFirst({ where: place }).then((page) => page?.line);

    const shelf = (title: string) => [{ courses: [draft(`For ${title}`, name)], for: title }];

    await add({ promise: "Bikes for town.", shelves: shelf("Riders") });
    await add({ promise: "Bikes, again.", shelves: shelf("riders") });

    await expect(readLine()).resolves.toBe("Bikes for town.");

    await add({ promise: "Bikes for town and for shops.", shelves: shelf("Shops") });

    await expect(readLine()).resolves.toBe("Bikes for town and for shops.");

    await db
      .update(tables.brandPages)
      .set({ editedAt: new Date(), line: "Ours." })
      .where(matching.brandPages(place));

    await add({ promise: "Bikes for schools.", shelves: shelf("Schools") });

    await expect(readLine()).resolves.toBe("Ours.");
  });

  it("opens a course at its address in any language, until it leaves the page", async () => {
    const { add, name, place, product } = await academyFixture();
    await add({ shelves: [{ courses: [draft("Arrive dry", name)], for: "Riders" }] });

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
