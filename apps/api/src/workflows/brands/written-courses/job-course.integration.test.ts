import { writeBrandCulture } from "@zoonk/ai/tasks/brands/write-brand-culture";
import { writeOpeningPath } from "@zoonk/ai/tasks/brands/write-opening-path";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { readWrittenCourse } from "@zoonk/core/brands/written-courses/written-course";
import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { startWriting } from "./start-writing";

vi.mock("@zoonk/ai/tasks/brands/write-brand-culture", () => ({ writeBrandCulture: vi.fn() }));
vi.mock("@zoonk/ai/tasks/brands/write-opening-path", () => ({ writeOpeningPath: vi.fn() }));

vi.mock("@zoonk/ai/tasks/identity/library-identity-decision", () => ({
  decideLibraryIdentity: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/identity/library-search-terms", () => ({ generateSearchTerms: vi.fn() }));

function path(...titles: string[]) {
  return {
    description: "Get ready for the job.",
    lessons: titles.map((title) => ({
      canDo: title,
      description: `Practice: ${title}.`,
      estimatedMinutes: 3,
      skills: [`${title} ${crypto.randomUUID()}`],
      title,
    })),
    objectives: ["Get ready"],
    skillKeys: [],
    title: "Ready for the job",
    tools: [],
  };
}

function mockWriters() {
  vi.mocked(writeBrandCulture).mockImplementation(async () =>
    taskResult(path("Tell a mistake early", "Say no kindly")),
  );

  vi.mocked(writeOpeningPath).mockImplementation(async ({ title }) =>
    taskResult(path(`Do the ${title} work`, "Answer a customer", "Practice interview")),
  );

  vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
    taskResult({ subjects: subjects.map(() => ({ terms: [] })) }),
  );

  vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });
}

async function companyWithJobs(titles: readonly string[]) {
  const { organization } = await brandSiteFixture();
  const organizationId = organization.id;

  const source = await sourceFixture({
    extractedText: "We say it the same day.",
    visibility: "public",
  });

  const document = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({ organizationId, origin: "upload", title: "How we work", topic: "culture" })
      .returning(),
  );

  await db
    .insert(tables.brandDocumentSources)
    .values({ documentId: document.id, sourceId: source.id });

  return db
    .insert(tables.brandOpenings)
    .values(
      titles.map((title, index) => ({
        applyUrl: "https://halden.example/apply",
        organizationId,
        slug: `job-${index}`,
        title,
      })),
    )
    .returning();
}

async function listLessons(openingId: string) {
  const course = await readWrittenCourse({ id: openingId, kind: "opening", language: "en" });

  const rows = await db.query.chapterLessons.findMany({
    orderBy: { position: "asc" },
    where: { chapterId: foundRow(course).chapterId },
    with: { lesson: true },
  });

  return rows.map(({ lesson, lessonId }) => ({ lessonId, title: lesson.title }));
}

describe("the lessons that prepare for a job", () => {
  it("wait for how the company works, which two jobs asked for at once share", async () => {
    mockWriters();
    const openings = await companyWithJobs(["mechanic", "lead"]);

    const runs = await Promise.all(
      openings.map(({ id }) => startWriting({ target: { id, kind: "opening", language: "en" } })),
    );

    await expect(Promise.all(runs.map((run) => getRun(run).returnValue))).resolves.toStrictEqual([
      { status: "ready" },
      { status: "ready" },
    ]);

    const [mechanic = [], lead = []] = await Promise.all(openings.map(({ id }) => listLessons(id)));

    expect(mechanic.map((lesson) => lesson.title)).toStrictEqual([
      "Tell a mistake early",
      "Say no kindly",
      "Do the mechanic work",
      "Answer a customer",
      "Practice interview",
    ]);

    expect(lead.slice(0, 2)).toStrictEqual(mechanic.slice(0, 2));
    expect(vi.mocked(writeBrandCulture)).toHaveBeenCalledOnce();
  });
});
