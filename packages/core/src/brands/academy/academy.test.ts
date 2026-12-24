import { type BrandAcademyCourse } from "@zoonk/ai/tasks/brands/write-brand-academy";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { getAcademy } from "./get-academy";
import { saveAcademy } from "./save-academy";

const PROVENANCE = {
  generatedAt: new Date("2026-12-24T00:00:00Z"),
  model: "test",
  promptVersion: "test",
  runId: "test",
};

function draft(title: string, product: string): BrandAcademyCourse {
  return {
    lessons: [
      { does: null, title: `Start ${title}` },
      { does: { part: "Logs the ride", quote: "Logs every ride" }, title: `Finish ${title}` },
    ],
    line: `${title} in one line.`,
    picture: "a bike chain",
    product,
    title,
  };
}

type Shelves = Parameters<typeof saveAcademy>[1]["academy"]["shelves"];
type HowTo = Parameters<typeof saveAcademy>[1]["academy"]["howTo"];

async function academyFixture() {
  const { organization, product } = await brandSiteFixture();
  const organizationId = organization.id;
  const place = { language: "en", organizationId };

  const add = async ({ howTo = [], shelves }: { howTo?: HowTo; shelves: Shelves }) =>
    prisma.$transaction((tx) =>
      saveAcademy(tx, {
        ...place,
        academy: { howTo, shelves },
        products: new Map([[product.name, product.id]]),
        provenance: PROVENANCE,
      }),
    );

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
    const { add, name, show } = await academyFixture();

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
});
