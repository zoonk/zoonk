import { writeBrandCulture } from "@zoonk/ai/tasks/brands/write-brand-culture";
import { writeOpeningPath } from "@zoonk/ai/tasks/brands/write-opening-path";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { readAnswerCourse } from "@zoonk/core/brands/problems/answer-course";
import { prisma, related } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { assert, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { startAnswer } from "./start-answer";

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

  await prisma.orm.public.BrandDocument.create({
    organizationId,
    origin: "upload",
    sources: (sources) => sources.create([{ sourceId: source.id }]),
    title: "How we work",
    topic: "culture",
  });

  return prisma.orm.public.BrandOpening.createAll(
    titles.map((title, index) => ({
      applyUrl: "https://halden.example/apply",
      organizationId,
      slug: `job-${index}`,
      title,
    })),
  );
}

async function listLessons(openingId: string) {
  const course = await readAnswerCourse({ id: openingId, kind: "opening", language: "en" });
  assert(course);

  const rows = await prisma.orm.public.ChapterLesson.where({ chapterId: course.chapterId })
    .orderBy((row) => row.position.asc())
    .include("lesson")
    .all();

  return rows.map(({ lesson, lessonId }) => ({ lessonId, title: related(lesson).title }));
}

describe("the lessons that prepare for a job", () => {
  it("wait for how the company works, which two jobs asked for at once share", async () => {
    mockWriters();
    const openings = await companyWithJobs(["mechanic", "lead"]);

    const runs = await Promise.all(
      openings.map(({ id }) => startAnswer({ target: { id, kind: "opening", language: "en" } })),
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
