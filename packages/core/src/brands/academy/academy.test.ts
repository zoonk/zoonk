import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { getAcademy, getAcademyCourse } from "./get-academy";
import { type ClaimedAcademy, type ClaimedCourse } from "./keep-academy-claims";
import { openAcademy, saveAcademyGroup } from "./save-academy";

const PROVENANCE = {
  generatedAt: new Date("2026-12-24T00:00:00Z"),
  model: "test",
  promptVersion: "test",
  runId: "test",
};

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
  const place = { language: "en", organizationId };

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
    const groups = await prisma.$transaction((tx) => openAcademy(tx, { ...place, academy }));
    const products = new Map([[product.name, product.id]]);

    const save = async (group: (typeof groups)[number]) =>
      prisma.$transaction((tx) => saveAcademyGroup(tx, { ...place, group, products, provenance }));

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

    await prisma.academyCourse.updateMany({
      data: { hiddenAt: new Date() },
      where: { course: { organizationId: place.organizationId, title: "Climb the hill" } },
    });

    await prisma.product.update({ data: { archivedAt: new Date() }, where: { id: product.id } });

    await expect(show()).resolves.toStrictEqual({ firstCourses: [], shelves: [] });

    await prisma.product.update({ data: { archivedAt: null }, where: { id: product.id } });

    await expect(show()).resolves.toMatchObject({
      shelves: [{ courses: ["Arrive dry"], title: "Riders" }],
    });
  });

  it("follows the main language's order and pictures in every other language", async () => {
    const { add, name, place, show } = await academyFixture();

    await prisma.brandSite.update({
      data: { languages: ["en", "pt"] },
      where: { organizationId: place.organizationId },
    });

    await add({
      shelves: [
        { courses: [draft("Arrive dry", name), draft("Climb the hill", name)], for: "Riders" },
      ],
    });

    const originals = await prisma.academyCourse.findMany({
      include: { course: true },
      orderBy: { position: "asc" },
      where: { course: { organizationId: place.organizationId } },
    });

    await prisma.course.updateMany({
      data: { imageUrl: "https://example.com/chain.webp" },
      where: { id: originals[1]?.courseId },
    });

    await Promise.all(
      originals.map(({ course, courseId, line, plan, position }) =>
        prisma.course.create({
          data: {
            academyCourse: {
              create: { language: "pt", line, originalId: courseId, plan: plan ?? [] },
            },
            description: line,
            language: "pt",
            normalizedTitle: `pt ${position}`,
            organizationId: place.organizationId,
            slug: `${course.slug}-pt`,
            title: `PT ${course.title}`,
          },
        }),
      ),
    );

    await prisma.academyCourse.update({
      data: { position: 9 },
      where: { courseId: originals[0]?.courseId ?? "" },
    });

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
    const readLine = () => prisma.brandPage.findFirst({ where: place }).then((page) => page?.line);
    const shelf = (title: string) => [{ courses: [draft(`For ${title}`, name)], for: title }];

    await add({ promise: "Bikes for town.", shelves: shelf("Riders") });
    await add({ promise: "Bikes, again.", shelves: shelf("riders") });

    await expect(readLine()).resolves.toBe("Bikes for town.");

    await add({ promise: "Bikes for town and for shops.", shelves: shelf("Shops") });

    await expect(readLine()).resolves.toBe("Bikes for town and for shops.");

    await prisma.brandPage.updateMany({
      data: { editedAt: new Date(), line: "Ours." },
      where: place,
    });

    await add({ promise: "Bikes for schools.", shelves: shelf("Schools") });

    await expect(readLine()).resolves.toBe("Ours.");
  });

  it("opens a course at its address in any language, until it leaves the page", async () => {
    const { add, name, place, product } = await academyFixture();
    await add({ shelves: [{ courses: [draft("Arrive dry", name)], for: "Riders" }] });

    const { course } = await prisma.academyCourse.findFirstOrThrow({
      include: { course: true },
      where: { course: { organizationId: place.organizationId } },
    });

    const translated = await prisma.course.create({
      data: {
        academyCourse: { create: { language: "pt", line: "", originalId: course.id, plan: [] } },
        language: "pt",
        normalizedTitle: "chegue seco",
        organizationId: place.organizationId,
        slug: "chegue-seco",
        title: "Chegue seco",
      },
    });

    const offer = (languages: string[]) =>
      prisma.brandSite.update({
        data: { languages },
        where: { organizationId: place.organizationId },
      });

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
    const hide = { data: { hiddenAt: new Date() }, where: { courseId: course.id } };
    const drop = { data: { archivedAt: new Date() }, where: { id: product.id } };

    await prisma.academyCourse.update(hide);

    await expect(both()).resolves.toStrictEqual([null, null]);

    await prisma.academyCourse.update({ ...hide, data: { hiddenAt: null } });
    await prisma.product.update(drop);

    await expect(both()).resolves.toStrictEqual([null, null]);

    await prisma.product.update({ ...drop, data: { archivedAt: null } });
    await prisma.course.update({ data: { archivedAt: new Date() }, where: { id: course.id } });

    await expect(open("en")).resolves.toBeNull();
  });
});
