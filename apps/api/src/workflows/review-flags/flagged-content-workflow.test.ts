import { generateStatuteDrills } from "@zoonk/ai/tasks/items/statute-drills";
import { writeItemSet } from "@zoonk/ai/tasks/items/write-item-set";
import { generateLessonLaws } from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { replaceSourceEdition } from "@zoonk/core/library/sources/replace-source-edition";
import { recordSourceChangeNotice } from "@zoonk/core/library/sources/source-change-notices";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, itemSetFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  sourceChangeNoticeFixture,
  sourceFixture,
  unnoticedSourceChangeFixture,
} from "@zoonk/testing/fixtures/sources";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { assert, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { start } from "workflow/api";
import {
  companyLesson,
  payingCompany,
  setAiPrice,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import { mockHookConflict } from "../../../mocks/workflow";
import { taskResult } from "../_test-utils/recorded-outputs";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { flaggedContentWorkflow } from "./flagged-content-workflow";

const LAW_TEXT =
  "Art. 13. A posse ocorrerá no prazo de quinze dias contados da publicação do ato de provimento.";

function drillResult() {
  return {
    data: {
      drills: [
        {
          context: null,
          difficulty: "medium",
          format: "trueFalse",
          isTrue: true,
          misconception: null,
          reason: "O art. 13 agora fixa quinze dias.",
          reference: "Art. 13",
          statement: "A posse ocorrerá no prazo de quinze dias contados da publicação do ato.",
        },
      ],
      dropped: [],
    },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "openai",
      requestedModel: "openai/gpt-6-luna",
      runId: "drills-run",
      usage: {},
    },
  } as unknown as Awaited<ReturnType<typeof generateStatuteDrills>>;
}

async function flagLawChange(sourceId: string): Promise<string[]> {
  const owed = await unnoticedSourceChangeFixture({ previousHash: "old", sourceId });

  const notice = await recordSourceChangeNotice({
    ...owed,
    contentHash: "new",
    fields: ["text"],
    language: "pt",
    message: "A lei mudou: a posse agora ocorre em quinze dias.",
    provenance: { generatedAt: new Date(), model: "test", promptVersion: "v1", runId: "r1" },
    sourceId,
  });

  assert(notice, "The owed change should get its notice.");
  const flags = await db.query.contentReviewFlags.findMany({ where: { noticeId: notice.id } });
  return flags.map((flag) => flag.id);
}

function guidelineFixture(extractedText: string | null) {
  return sourceFixture({
    extractedText,
    language: "en",
    structure: { images: 0, pages: null, topic: "guideline" },
  });
}

function replaceGuideline({ next, old }: { next: { id: string }; old: { id: string } }) {
  return replaceSourceEdition({
    notice: {
      language: "en",
      message: "A newer edition replaced the guideline.",
      provenance: { generatedAt: new Date(), model: "test", promptVersion: "v1", runId: "r1" },
    },
    previousSourceId: old.id,
    sourceId: next.id,
  });
}

describe(flaggedContentWorkflow, () => {
  beforeEach(() => {
    vi.mocked(start).mockClear();
  });

  it("rewrites a flagged lesson and replaces its law’s fill-in-the-blank drill in place", async () => {
    const [law, skill, lesson] = await Promise.all([
      sourceFixture({
        extractedText: LAW_TEXT,
        language: "pt",
        title: "Lei nº 8.112, de 11 de dezembro de 1990",
      }),
      skillFixture(),
      libraryLessonFixture({ contentStatus: "completed" }),
    ]);

    const writtenBefore = new Date(Date.now() - MS_PER_DAY);

    const [drill] = await Promise.all([
      itemFixture({
        format: "typed",
        generatedAt: writtenBefore,
        language: "pt",
        skillId: skill.id,
        sourceCitation: "Lei nº 8.112, Art. 13",
        sourceId: law.id,
      }),
      libraryStepFixture({ generatedAt: writtenBefore, lessonId: lesson.id, sourceId: law.id }),
    ]);

    const flagIds = await flagLawChange(law.id);

    vi.mocked(generateStatuteDrills).mockResolvedValueOnce(
      taskResult({
        drills: [
          {
            acceptedAnswers: ["quinze"],
            context: null,
            difficulty: "medium" as const,
            format: "typed" as const,
            image: null,
            keyPoints: ["Prazo para a posse"],
            question:
              "A posse ocorrerá no prazo de ____ dias contados da publicação do ato de provimento.",
            reference: "Art. 13",
            sampleAnswer:
              "A posse ocorrerá no prazo de quinze dias contados da publicação do ato de provimento.",
            visual: null,
          },
        ],
        dropped: [],
      }),
    );

    await expect(flaggedContentWorkflow({ flagIds })).resolves.toStrictEqual({
      drillsRewritten: 1,
      itemsRewritten: 0,
      lessonsPulled: [lesson.id],
    });

    expect(start).toHaveBeenCalledWith(
      lessonContentWorkflow,
      [{ lessonId: lesson.id, payer: { holdId: null } }],
      { hook: { token: `lesson-content:${lesson.id}` } },
    );

    expect(vi.mocked(generateStatuteDrills).mock.calls[0]?.[0]).toMatchObject({
      articles: [{ reference: "Art. 13", text: expect.stringContaining("quinze dias") }],
      count: 1,
      style: "typed",
    });

    const [pulled, rewritten, drillFlag] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      db.query.items.findFirst({ where: { id: drill.id } }).then(foundRow),
      db.query.contentReviewFlags.findFirst({ where: { itemId: drill.id } }).then(foundRow),
    ]);

    expect(pulled.contentStatus).toBe("failed");
    expect(rewritten).toMatchObject({ content: { acceptedAnswers: ["quinze"] }, format: "typed" });
    expect(drillFlag.status).toBe("rewritten");
  });

  it("puts a company's outdated lesson on its bill, and leaves it up while the limit is full", async () => {
    setAiPrice();

    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    const [paying, full] = await Promise.all([payingCompany(), payingCompany({ limit: 49 })]);

    const flagged = await Promise.all(
      [paying, full].map(async ({ organizationId }) => {
        const [lesson, source] = await Promise.all([
          companyLesson({ organizationId }),
          sourceFixture(),
        ]);

        const notice = await sourceChangeNoticeFixture({ sourceId: source.id });

        const flag = foundRow(
          await db
            .insert(tables.contentReviewFlags)
            .values({ lessonId: lesson.id, noticeId: notice.id })
            .returning(),
        );

        return { flagId: flag.id, lessonId: lesson.id };
      }),
    );

    const [rewritten, waiting] = flagged.map(({ lessonId }) => lessonId);

    await expect(
      flaggedContentWorkflow({ flagIds: flagged.map(({ flagId }) => flagId) }),
    ).resolves.toMatchObject({ lessonsPulled: [rewritten] });

    const hold = foundRow(
      await db.query.brandHolds.findFirst({ where: { lessonId: foundRow(rewritten) } }),
    );

    expect(start).toHaveBeenCalledExactlyOnceWith(
      lessonContentWorkflow,
      [{ lessonId: rewritten, payer: { holdId: hold.id } }],
      expect.anything(),
    );

    await expect(
      db.query.lessons.findFirst({ where: { id: foundRow(waiting) } }),
    ).resolves.toMatchObject({ contentStatus: "completed" });
  });

  it("keeps a drill flagged when its rewrite fails, and still rewrites the other article's drills", async () => {
    const [law, skill] = await Promise.all([
      sourceFixture({
        extractedText: `${LAW_TEXT}\nArt. 14. O exercício ocorrerá no prazo de quinze dias contados da posse.`,
        language: "pt",
        title: "Lei nº 8.112, de 11 de dezembro de 1990",
      }),
      skillFixture(),
    ]);

    const writtenBefore = new Date(Date.now() - MS_PER_DAY);

    const [rewritten, failed] = await Promise.all(
      ["Art. 13", "Art. 14"].map((article) =>
        itemFixture({
          format: "trueFalse",
          generatedAt: writtenBefore,
          language: "pt",
          skillId: skill.id,
          sourceCitation: `Lei nº 8.112, ${article}`,
          sourceId: law.id,
        }),
      ),
    );

    const flagIds = await flagLawChange(law.id);

    vi.mocked(generateStatuteDrills).mockImplementation(async ({ articles }) => {
      if (articles[0]?.reference === "Art. 14") {
        throw new Error("Provider unavailable");
      }

      return drillResult();
    });

    await expect(flaggedContentWorkflow({ flagIds })).resolves.toStrictEqual({
      drillsRewritten: 1,
      itemsRewritten: 0,
      lessonsPulled: [],
    });

    const [rewrittenFlag, failedFlag, failedDrill] = await Promise.all([
      db.query.contentReviewFlags
        .findFirst({ where: { itemId: foundRow(rewritten).id } })
        .then(foundRow),
      db.query.contentReviewFlags
        .findFirst({ where: { itemId: foundRow(failed).id } })
        .then(foundRow),
      db.query.items.findFirst({ where: { id: foundRow(failed).id } }).then(foundRow),
    ]);

    expect(rewrittenFlag.status).toBe("rewritten");

    expect(failedFlag).toMatchObject({ rewriteFailedAt: expect.any(Date), status: "open" });
    expect(failedDrill.content).toStrictEqual(failed?.content);
    expect(start).not.toHaveBeenCalled();
  });

  it("leaves the flags for a later run when the run before it is still working after the longest wait", async () => {
    const [law, skill] = await Promise.all([
      sourceFixture({
        extractedText: LAW_TEXT,
        language: "pt",
        title: "Lei nº 8.112, de 11 de dezembro de 1990",
      }),
      skillFixture(),
    ]);

    const drill = await itemFixture({
      format: "trueFalse",
      generatedAt: new Date(Date.now() - MS_PER_DAY),
      language: "pt",
      skillId: skill.id,
      sourceCitation: "Lei nº 8.112, Art. 13",
      sourceId: law.id,
    });

    const flagIds = await flagLawChange(law.id);
    vi.mocked(generateStatuteDrills).mockResolvedValue(drillResult());

    mockHookConflict(
      { returnValue: Promise.withResolvers<never>().promise, runId: "sweep-run" },
      { tokens: /^flagged-content$/u },
    );

    await expect(flaggedContentWorkflow({ flagIds })).resolves.toStrictEqual({
      drillsRewritten: 0,
      itemsRewritten: 0,
      lessonsPulled: [],
    });

    expect(generateStatuteDrills).not.toHaveBeenCalled();

    await expect(
      db.query.contentReviewFlags.findFirst({ where: { itemId: drill.id } }).then(foundRow),
    ).resolves.toMatchObject({ rewriteFailedAt: null, status: "open" });
  });

  it("writes a flagged practice set again from a guideline's newer edition and retires the old one", async () => {
    const [old, next, first, second] = await Promise.all([
      guidelineFixture("Definition. Two failed clinical pregnancies seen on ultrasound."),
      guidelineFixture(
        "Definition. Recurrent pregnancy loss is two pregnancy losses confirmed by hCG; ultrasound is not required.",
      ),
      skillFixture({ description: "When losses count toward recurrent pregnancy loss" }),
      skillFixture({ description: "When to start investigating recurrent loss" }),
    ]);

    const set = await itemSetFixture({ language: "en" });

    const flagged = await Promise.all(
      [first, second].map((skill, setPosition) =>
        itemFixture({
          setId: set.id,
          setPosition,
          skillId: skill.id,
          sourceHash: old.contentHash,
          sourceId: old.id,
        }),
      ),
    );

    const { noticeId } = await replaceGuideline({ next, old });

    const flags = await db.query.contentReviewFlags.findMany({
      where: { noticeId: noticeId ?? "" },
    });

    vi.mocked(writeItemSet).mockResolvedValueOnce(
      taskResult({
        request: null,
        set: {
          kind: "case",
          questions: [1, 2, 1].map((skill, index) => ({
            difficulty: "medium" as const,
            evidence: "two losses confirmed by blood hCG",
            fixedOrder: false,
            format: "multipleChoice" as const,
            options: [
              {
                isCorrect: true,
                misconception: null,
                reason: "hCG confirms it.",
                text: `Yes ${index}`,
              },
              {
                isCorrect: false,
                misconception: "Needs ultrasound",
                reason: "No.",
                text: `No ${index}`,
              },
              {
                isCorrect: false,
                misconception: "Needs tissue",
                reason: "No.",
                text: `Tissue ${index}`,
              },
              {
                isCorrect: false,
                misconception: "Needs three",
                reason: "No.",
                text: `Three ${index}`,
              },
            ],
            question: `Does a loss confirmed only by hCG count? ${crypto.randomUUID()}`,
            skill,
          })),
          text: [
            "Ana, 34, comes to the clinic after two early pregnancy losses this year.",
            "She had two losses confirmed by blood hCG before any ultrasound could be done,",
            "and no tissue was examined after either loss. She has no living children, no",
            "known thyroid disease and regular cycles. Her partner is healthy. She asks",
            "whether her losses count toward recurrent pregnancy loss and whether she should",
            "be investigated now or wait for a third loss, as a friend was told years ago.",
          ].join(" "),
          title: "Two early losses",
          visual: null,
        },
      }),
    );

    await expect(
      flaggedContentWorkflow({ flagIds: flags.map((flag) => flag.id) }),
    ).resolves.toMatchObject({ itemsRewritten: 2 });

    expect(vi.mocked(writeItemSet).mock.calls[0]?.[0].sources).toContain(
      "ultrasound is not required",
    );

    expect(generateLessonLaws).not.toHaveBeenCalled();

    const [retired, written] = await Promise.all([
      db.query.items.findMany({ where: { id: { in: flagged.map((item) => item.id) } } }),
      db.query.items.findMany({ where: { setId: { ne: set.id }, sourceId: next.id } }),
    ]);

    expect(retired.every((item) => item.retiredAt !== null)).toBe(true);
    expect(written.length).toBeGreaterThan(0);

    await expect(
      db.$count(
        tables.contentReviewFlags,
        matching.contentReviewFlags({ id: { in: flags.map((flag) => flag.id) }, status: "open" }),
      ),
    ).resolves.toBe(0);
  });

  it("keeps a flagged set's flags open when the edition its notice is about can't be read", async () => {
    const [old, next, skill] = await Promise.all([
      guidelineFixture("Definition. Two failed clinical pregnancies seen on ultrasound."),
      guidelineFixture(null),
      skillFixture({ description: "When losses count toward recurrent pregnancy loss" }),
    ]);

    const set = await itemSetFixture({ language: "en" });

    const item = await itemFixture({
      setId: set.id,
      setPosition: 0,
      skillId: skill.id,
      sourceHash: old.contentHash,
      sourceId: old.id,
    });

    const { noticeId } = await replaceGuideline({ next, old });

    const flags = await db.query.contentReviewFlags.findMany({
      where: { noticeId: noticeId ?? "" },
    });

    await expect(
      flaggedContentWorkflow({ flagIds: flags.map((flag) => flag.id) }),
    ).resolves.toMatchObject({ itemsRewritten: 0 });

    expect(writeItemSet).not.toHaveBeenCalled();
    expect(generateLessonLaws).not.toHaveBeenCalled();

    await expect(
      db.query.contentReviewFlags.findFirst({ where: { itemId: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ rewriteFailedAt: expect.any(Date), status: "open" });
  });

  it("retires a skill's flagged placement question, so the next placement writes it from the newer edition", async () => {
    const [old, next, skill] = await Promise.all([
      guidelineFixture("Definition. Two failed clinical pregnancies seen on ultrasound."),
      guidelineFixture("Definition. Two losses confirmed by hCG; ultrasound is not required."),
      skillFixture(),
    ]);

    const item = await itemFixture({
      skillId: skill.id,
      sourceHash: old.contentHash,
      sourceId: old.id,
    });

    const { noticeId } = await replaceGuideline({ next, old });

    const flags = await db.query.contentReviewFlags.findMany({
      where: { noticeId: noticeId ?? "" },
    });

    await expect(
      flaggedContentWorkflow({ flagIds: flags.map((flag) => flag.id) }),
    ).resolves.toMatchObject({ itemsRewritten: 1 });

    await expect(
      db.query.items.findFirst({ where: { id: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ retiredAt: expect.any(Date) });

    await expect(
      db.query.contentReviewFlags.findFirst({ where: { itemId: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "rewritten" });
  });
});
