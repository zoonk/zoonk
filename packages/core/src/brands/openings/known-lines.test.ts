import { matchOpeningSkills } from "@zoonk/ai/tasks/brands/match-opening-skills";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture, lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { skillFixture, skillsFixture } from "@zoonk/testing/fixtures/skills";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { publishBrandChanges, undoBrandChanges } from "../changes/publish-brand-changes";
import { publishEdits } from "../changes/publish-edits";
import { academyCourseFixture } from "../problems/_test-utils/academy-course";
import { writeOwnLines } from "./_utils/line-rows";
import { getOpeningChapterKey } from "./_utils/opening-chapter";
import { getKnownOpeningLines } from "./get-known-lines";
import { getBrandOpening } from "./get-openings";
import { countFailedMatch, listOwedMatches, matchOpeningLines } from "./match-lines";

vi.mock("@zoonk/ai/tasks/brands/match-opening-skills", () => ({ matchOpeningSkills: vi.fn() }));

const LEARNED = { recallDays: 3, reps: 5, stability: 30 };

/** One written lesson of the chapter for each skill. */
async function teach({
  chapterId,
  language = "en",
  organizationId,
  skillIds,
}: {
  chapterId: string;
  language?: string;
  organizationId: string;
  skillIds: readonly string[];
}) {
  await Promise.all(
    skillIds.map(async (skillId, position) => {
      const { lesson } = await playableLessonFixture({ lesson: { language, organizationId } });

      await Promise.all([
        chapterLessonFixture({ chapterId, lessonId: lesson.id, position }),
        lessonSkillFixture({ lessonId: lesson.id, skillId }),
      ]);
    }),
  );
}

/** A job whose two lessons are written: reading a drawing, then programming a machine. */
async function preparedJob() {
  const { organization, owner } = await brandSiteFixture({ site: { languages: ["en", "pt"] } });
  const organizationId = organization.id;

  const opening = foundRow(
    await db
      .insert(tables.brandOpenings)
      .values({
        applyUrl: "https://apply.example",
        generatedAt: new Date("2026-01-01"),
        language: "en",
        organizationId,
        slug: "engineer",
        title: "Engineer",
      })
      .returning(),
  );

  await db.transaction((tx) =>
    writeOwnLines(tx, {
      language: "en",
      lines: [
        { section: "does", text: "Prove a part on a machine" },
        { section: "asks", text: "Read drawings and program machines" },
        { section: "asks", text: "Read drawings" },
        { section: "asks", text: "5 years of experience" },
      ],
      openingId: opening.id,
    }),
  );

  const [drawings, machines] = await skillsFixture(["Read a drawing", "Program a machine"]);
  const skillIds = [foundRow(drawings).id, foundRow(machines).id] as const;

  const chapter = await libraryChapterFixture({
    identityKey: getOpeningChapterKey(opening.id),
    organizationId,
    outlineStatus: "completed",
  });

  await teach({ chapterId: chapter.id, organizationId, skillIds });

  return { brandSlug: organization.slug, opening, organizationId, owner, skillIds };
}

function answer(lines: number[][]) {
  vi.mocked(matchOpeningSkills).mockResolvedValueOnce(
    taskResult({ lines }) as unknown as Awaited<ReturnType<typeof matchOpeningSkills>>,
  );
}

async function readAsks({ brandSlug }: { brandSlug: string }, language = "en") {
  const job = await getBrandOpening({ brandSlug, language, openingSlug: "engineer" });
  return job?.sections.find(({ kind }) => kind === "asks")?.lines ?? [];
}

describe("what someone already has of what a job asks for", () => {
  it("counts the lessons of each line, and checks one only with all of its skills", async () => {
    const job = await preparedJob();
    const { opening, organizationId, skillIds } = job;
    const match = { language: "en", openingId: opening.id };

    await expect(listOwedMatches(organizationId)).resolves.toStrictEqual([match]);

    answer([[0, 1], [0], []]);
    await matchOpeningLines(match);

    await expect(listOwedMatches(organizationId)).resolves.toStrictEqual([]);

    const asks = await readAsks(job);

    expect(asks.map(({ lessons }) => lessons)).toStrictEqual([2, 1, 0]);

    const [learner, stranger] = await Promise.all([userFixture(), userFixture()]);
    await learnerSkillFixture({ ...LEARNED, skillId: skillIds[0], userId: learner.id });
    const read = () => getKnownOpeningLines({ openingId: opening.id });

    await signInAs(learner);

    await expect(read()).resolves.toStrictEqual({ lineIds: [asks[1]?.id], status: "ready" });

    await signInAs(stranger);

    await expect(read()).resolves.toStrictEqual({ lineIds: [], status: "ready" });
  });

  it("asks again only about a line the company changed", async () => {
    const job = await preparedJob();
    const { opening, organizationId } = job;
    const match = { language: "en", openingId: opening.id };
    answer([[0, 1], [0], [1]]);
    await matchOpeningLines(match);

    await db.transaction((tx) =>
      writeOwnLines(tx, {
        language: "en",
        lines: [
          { section: "asks", text: "Read drawings" },
          { section: "asks", text: "Program a five-axis machine" },
        ],
        openingId: opening.id,
        sections: ["asks"],
      }),
    );

    await expect(listOwedMatches(organizationId)).resolves.toStrictEqual([match]);

    answer([[1]]);
    await matchOpeningLines(match);

    expect(vi.mocked(matchOpeningSkills)).toHaveBeenLastCalledWith(
      expect.objectContaining({ lines: ["Program a five-axis machine"] }),
    );

    const asks = await readAsks(job);

    expect(asks).toMatchObject([
      { lessons: 1, text: "Read drawings" },
      { lessons: 1, text: "Program a five-axis machine" },
    ]);
  });

  it("owes each language its own comparison, one that found nothing included", async () => {
    const { opening, organizationId } = await preparedJob();
    const [en, pt] = ["en", "pt"].map((language) => ({ language, openingId: opening.id }));

    const [chapter, drawing, machine] = await Promise.all([
      libraryChapterFixture({
        identityKey: getOpeningChapterKey(opening.id),
        language: "pt",
        organizationId,
        outlineStatus: "completed",
      }),
      skillFixture({ language: "pt", name: "Ler um desenho" }),
      skillFixture({ language: "pt", name: "Programar uma máquina" }),
    ]);

    const portuguese = { chapterId: chapter.id, language: "pt", organizationId };
    await teach({ ...portuguese, skillIds: [drawing.id] });

    await expect(listOwedMatches(organizationId)).resolves.toHaveLength(2);

    answer([[], [], []]);
    await matchOpeningLines(foundRow(en));

    await expect(listOwedMatches(organizationId)).resolves.toStrictEqual([pt]);

    await Promise.all([1, 2, 3].map(() => countFailedMatch(foundRow(pt))));

    await expect(listOwedMatches(organizationId)).resolves.toStrictEqual([]);

    // Its lessons change, so there's something new to compare.
    await db.delete(tables.chapterLessons).where(eq(tables.chapterLessons.chapterId, chapter.id));
    await teach({ ...portuguese, skillIds: [drawing.id, machine.id] });

    await expect(listOwedMatches(organizationId)).resolves.toStrictEqual([pt]);
  });

  it("brings a line back with its lessons and translations when its edit is undone", async () => {
    const job = await preparedJob();
    const { opening, organizationId, owner } = job;
    answer([[0, 1], [0], []]);
    await matchOpeningLines({ language: "en", openingId: opening.id });
    const before = await readAsks(job);

    const lines = await db.query.openingLines.findMany({
      where: { openingId: opening.id },
      with: { words: true },
    });

    await db
      .insert(tables.openingLineWords)
      .values(
        lines.flatMap(({ id, words }) =>
          words.map(({ text }) => ({ language: "pt", lineId: id, text: `${text} (pt)` })),
        ),
      );

    await subscriptionFixture({ plan: "brand", referenceId: organizationId });
    await signInAs(owner);

    const published = await publishBrandChanges({
      input: {
        fixes: [
          {
            changes: [
              { id: opening.id, model: "BrandOpening", set: { asks: ["Read a sketch", "German"] } },
            ],
          },
        ],
      },
      organizationId,
    });

    expect(published).toMatchObject({ fixes: [{ status: "applied" }] });

    await expect(readAsks(job)).resolves.toMatchObject([
      { lessons: 0, text: "Read a sketch" },
      { lessons: 0, text: "German" },
    ]);

    await undoBrandChanges({
      input: { batchId: "batchId" in published ? published.batchId : "" },
      organizationId,
    });

    await expect(readAsks(job)).resolves.toStrictEqual(before);

    await expect(readAsks(job, "pt")).resolves.toMatchObject(
      before.map(({ text }) => ({ text: `${text} (pt)` })),
    );
  });

  it("ties a line to what it was tied to once an edit of its courses is undone", async () => {
    const job = await preparedJob();
    const { opening, organizationId, owner, skillIds } = job;
    const product = foundRow(await db.query.products.findFirst({ where: { organizationId } }));

    const [course, chapter] = await Promise.all([
      academyCourseFixture({ organizationId, productId: product.id, title: "Workshop skills" }),
      libraryChapterFixture({ organizationId, outlineStatus: "completed" }),
      subscriptionFixture({ plan: "brand", referenceId: organizationId }),
    ]);

    await courseChapterFixture({ chapterId: chapter.id, courseId: course.id });

    // The course teaches both, and the line asks for the first alone.
    await teach({ chapterId: chapter.id, organizationId, skillIds });

    answer([[0, 1], [0], []]);
    await matchOpeningLines({ language: "en", openingId: opening.id });
    const line = foundRow((await readAsks(job))[1]);

    const readSkills = async () => {
      const rows = await db.query.openingLineSkills.findMany({ where: { lineId: line.id } });
      return rows.map(({ skillId }) => skillId);
    };

    await signInAs(owner);

    const removed = await publishEdits({
      edits: [
        { id: line.id, model: "OpeningLine", setCourses: [], was: { setCourses: [course.id] } },
      ],
      organizationId,
    });

    await expect(readSkills()).resolves.toStrictEqual([]);

    const undo = (published: object) =>
      undoBrandChanges({
        input: { batchId: "batchId" in published ? published.batchId : "" },
        organizationId,
      });

    const undone = await undo(removed);

    expect(undone).toMatchObject({ fixes: [{ status: "applied" }] });
    await expect(readSkills()).resolves.toStrictEqual([skillIds[0]]);

    await undo(undone);

    await expect(readSkills()).resolves.toStrictEqual([]);
  });
});
