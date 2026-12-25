import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { loadLessonDocuments } from "../lessons/_utils/lesson-sources";
import { reconcileItemReviewFlags } from "./content-review-flags";
import { replaceSourceEdition } from "./replace-source-edition";

const NOTICE = {
  language: "en",
  message: "A newer edition of the guideline replaced the one lessons were written from.",
  provenance: generatedProvenance({ model: "test/model", promptVersion: "v1", runId: "r1" }),
};

const FILLER = Array.from({ length: 40 }, () => "Background the lesson doesn't need.").join(" ");

function guidelineText(definition: string): string {
  return [
    ...Array.from({ length: 6 }, (_, index) => `History ${index}. ${FILLER}`),
    `Definition. Recurrent pregnancy loss: ${definition} ${FILLER}`,
    `Evaluation. ${FILLER}`,
  ].join("\n\n");
}

function guideline(definition: string) {
  return sourceFixture({
    contentHash: `hash-${randomUUID()}`,
    extractedText: guidelineText(definition),
    language: "en",
    mimeType: "text/html",
    nextCheckAt: new Date(),
    publisher: "ASRM",
    structure: { images: 0, pages: null, topic: "guideline" },
    title: `Recurrent pregnancy loss: a committee opinion ${randomUUID()}`,
    url: `https://www.asrm.org/practice-guidance/${randomUUID()}`,
  });
}

async function builtOnOldEdition() {
  const [old, next, skill, lesson] = await Promise.all([
    guideline("two or more failed clinical pregnancies, seen on ultrasound."),
    guideline("two or more pregnancy losses confirmed by hCG; ultrasound is not required."),
    skillFixture({ name: "Apply the definition of recurrent pregnancy loss" }),
    libraryLessonFixture({
      contentStatus: "completed",
      description: "How many losses define recurrent pregnancy loss.",
      language: "pt",
      title: "Definição de perda gestacional recorrente",
    }),
  ]);

  const step = await libraryStepFixture({ lessonId: lesson.id, position: 0 });

  const [item] = await Promise.all([
    itemFixture({ skillId: skill.id, sourceHash: old.contentHash, sourceId: old.id }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    db
      .insert(tables.stepSources)
      .values({ contentHash: old.contentHash, sourceId: old.id, stepId: step.id })
      .returning()
      .then(foundRow),
    db
      .insert(tables.lessonSources)
      .values({
        articles: ["section 1"],
        lessonId: lesson.id,
        searchTerms: ["recurrent pregnancy loss definition"],
        sourceId: old.id,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.sourceLookups)
      .values({
        checkedAt: new Date(),
        issuer: "asrm",
        kind: "guideline",
        language: "en",
        name: `recurrent pregnancy loss ${randomUUID()}`,
        sourceId: old.id,
      })
      .returning()
      .then(foundRow),
    db
      .insert(tables.tutorSharedAnswers)
      .values({
        answer: "Two clinical pregnancy losses, per the ASRM.",
        model: "test/model",
        promptVersion: "v1",
        question: "What counts?",
        runId: "r1",
        stepId: step.id,
        suggestion: "deeper",
      })
      .returning()
      .then(foundRow),
  ]);

  return { item, lesson, next, old, step };
}

function listOpenFlags(target: { itemId: string } | { lessonId: string }) {
  return db.query.contentReviewFlags.findMany({
    where: { ...target, status: "open" },
    with: { notice: { columns: { sourceId: true } } },
  });
}

describe(replaceSourceEdition, () => {
  it("moves everything onto the newer edition and flags what was written from the old one", async () => {
    const { item, lesson, next, old, step } = await builtOnOldEdition();

    const replaced = await replaceSourceEdition({
      notice: NOTICE,
      previousSourceId: old.id,
      sourceId: next.id,
    });

    const [stored, lookups, links, lessonFlags, itemFlags, answers] = await Promise.all([
      db.query.sources.findFirst({ where: { id: old.id } }).then(foundRow),
      db.query.sourceLookups.findMany({ where: { sourceId: { in: [old.id, next.id] } } }),
      db.query.lessonSources.findMany({ where: { lessonId: lesson.id } }),
      listOpenFlags({ lessonId: lesson.id }),
      listOpenFlags({ itemId: item.id }),
      db.$count(tables.tutorSharedAnswers, eq(tables.tutorSharedAnswers.stepId, step.id)),
    ]);

    expect(stored).toMatchObject({ nextCheckAt: null, replacedById: next.id });
    expect(lookups.map((lookup) => lookup.sourceId)).toStrictEqual([next.id]);

    expect(links).toStrictEqual([
      expect.objectContaining({
        searchTerms: ["recurrent pregnancy loss definition"],
        sourceId: next.id,
      }),
    ]);

    const { sources } = await loadLessonDocuments({
      chapterId: null,
      courseId: null,
      lessonId: lesson.id,
      query: "recurrent pregnancy loss definition",
    });

    const read = sources.map((page) => page.text).join("\n");

    expect(read).toContain("ultrasound is not required");
    expect(read).not.toContain("seen on ultrasound");

    expect(lessonFlags).toMatchObject([{ noticeId: replaced?.noticeId }]);
    expect(itemFlags).toMatchObject([{ noticeId: replaced?.noticeId }]);
    expect(answers).toBe(0);
  });

  it("leaves one link to the newer edition for a lesson that already linked both", async () => {
    const { lesson, next, old } = await builtOnOldEdition();

    await db
      .insert(tables.lessonSources)
      .values({ articles: [], lessonId: lesson.id, sourceId: next.id });

    await replaceSourceEdition({ notice: NOTICE, previousSourceId: old.id, sourceId: next.id });

    const links = await db.query.lessonSources.findMany({ where: { lessonId: lesson.id } });

    expect(links.map((link) => link.sourceId)).toStrictEqual([next.id]);
  });

  it("replaces an edition once when two checks find the newer one at the same time", async () => {
    const { next, old } = await builtOnOldEdition();
    const input = { notice: NOTICE, previousSourceId: old.id, sourceId: next.id };

    const results = await Promise.all([replaceSourceEdition(input), replaceSourceEdition(input)]);

    expect(results.filter((result) => result.noticeId)).toHaveLength(1);

    await expect(
      db.$count(tables.sourceChangeNotices, eq(tables.sourceChangeNotices.sourceId, next.id)),
    ).resolves.toBe(1);
  });

  it("answers both checks with the edition that won when they find different copies at once", async () => {
    const { next, old } = await builtOnOldEdition();
    const copy = await guideline("two or more pregnancy losses confirmed by hCG.");

    const results = await Promise.all([
      replaceSourceEdition({ notice: NOTICE, previousSourceId: old.id, sourceId: next.id }),
      replaceSourceEdition({ notice: NOTICE, previousSourceId: old.id, sourceId: copy.id }),
    ]);

    const stored = foundRow(await db.query.sources.findFirst({ where: { id: old.id } }));

    expect(results.map((result) => result.sourceId)).toStrictEqual([
      stored.replacedById,
      stored.replacedById,
    ]);
  });
});

describe("content saved from an edition a newer one replaced", () => {
  it("keeps a flagged question flagged, and flags a new one, when either is saved from the old edition", async () => {
    const { item, next, old } = await builtOnOldEdition();
    await replaceSourceEdition({ notice: NOTICE, previousSourceId: old.id, sourceId: next.id });

    const skill = await skillFixture();

    const late = await itemFixture({
      skillId: skill.id,
      sourceHash: old.contentHash,
      sourceId: old.id,
    });

    await db.transaction((tx) =>
      reconcileItemReviewFlags(tx, {
        itemIds: [item.id, late.id],
        source: { contentHash: old.contentHash, sourceId: old.id },
      }),
    );

    const flagged = await Promise.all([
      listOpenFlags({ itemId: item.id }),
      listOpenFlags({ itemId: late.id }),
    ]);

    expect(flagged).toMatchObject([
      [{ notice: { sourceId: next.id } }],
      [{ notice: { sourceId: next.id } }],
    ]);
  });

  it("resolves the flag once the question is written from the newer edition", async () => {
    const { item, next, old } = await builtOnOldEdition();
    await replaceSourceEdition({ notice: NOTICE, previousSourceId: old.id, sourceId: next.id });

    await db.transaction((tx) =>
      reconcileItemReviewFlags(tx, {
        itemIds: [item.id],
        source: { contentHash: next.contentHash, sourceId: next.id },
      }),
    );

    await expect(listOpenFlags({ itemId: item.id })).resolves.toHaveLength(0);
  });
});
