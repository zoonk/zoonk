import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { checkLessonImage } from "@zoonk/ai/tasks/images/image-check";
import { prisma } from "@zoonk/db";
import { courseCategoryFixture, courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { storeBlobUploads } from "../../_test-utils/blob-uploads";
import { mockSearchTerms } from "../identity/_test-utils/identity-mocks";
import {
  drawBlankImage,
  drawTestImage,
  mockDrawnImages,
  mockDrawnImagesAtOnce,
  mockImageScene,
  resetImageModels,
  testScene,
} from "../media/_test-utils/image-mocks";
import {
  generatedMultipleChoice,
  generatedProvenance,
  generatedTypedItem,
} from "./_test-utils/generated-items";
import { createItems } from "./create-items";
import { parseItemContent } from "./item-content";

const FIGURE_CONTEXT = "Na figura, uma seta aponta para uma organela da célula vegetal.";

function evenOption(text: string, isCorrect: boolean) {
  return {
    isCorrect,
    misconception: isCorrect ? null : `Picks ${text}`,
    reason: `${text} reason.`,
    text,
  };
}

function mockUploads() {
  resetImageModels();
  storeBlobUploads();
}

const figure = {
  alt: "A plant cell with its chloroplast labeled.",
  prompt: "A plant cell with the chloroplast, nucleus and cell wall labeled.",
};

async function biologySkill() {
  const course = await courseFixture({ title: "Biologia" });

  const [chapter, skill] = await Promise.all([
    libraryChapterFixture({ homeCourseId: course.id, title: "Célula" }),
    skillFixture({ language: "pt", name: "Organelas da célula vegetal" }),
    courseCategoryFixture({ category: "science", courseId: course.id }),
  ]);

  await prisma.chapterSkill.create({ data: { chapterId: chapter.id, skillId: skill.id } });
  return skill;
}

describe(createItems, () => {
  it("stores checked items with their exam, field, difficulty and provenance", async () => {
    const [skill, exam] = await Promise.all([skillFixture(), examBlueprintFixture()]);
    const provenance = generatedProvenance();
    const item = generatedMultipleChoice({ difficulty: "hard" });

    const { created, rejected } = await createItems({
      examBlueprintId: exam.id,
      field: "nursing",
      format: "multipleChoice",
      items: [item],
      language: "pt",
      provenance,
      skillId: skill.id,
    });

    expect(rejected).toStrictEqual([]);
    expect(created).toHaveLength(1);

    expect(created[0]).toMatchObject({
      difficulty: 1,
      examBlueprintId: exam.id,
      field: "nursing",
      format: "multipleChoice",
      generatedAt: new Date(provenance.generatedAt),
      language: "pt",
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      runId: provenance.runId,
      skillId: skill.id,
    });

    const { difficulty: _difficulty, format: _format, ...expectedContent } = item;

    expect(
      parseItemContent({ content: created[0]!.content, format: "multipleChoice" }),
    ).toStrictEqual({ content: { ...expectedContent, select: 1 }, format: "multipleChoice" });
  });

  it("reads a language goal's options in the practiced language and its setup in the learner's", async () => {
    const skill = await skillFixture({ language: "pt", targetLanguage: "en" });

    const item = generatedMultipleChoice({
      options: [
        {
          isCorrect: true,
          misconception: null,
          reason: "O aluguel é mil dólares.",
          text: "$1,000",
        },
        {
          isCorrect: false,
          misconception: "Lê a vírgula como decimal",
          reason: "Isso é um dólar.",
          text: "$1",
        },
      ],
    });

    const { created, rejected } = await createItems({
      format: "multipleChoice",
      items: [item, { ...item, context: "Observe a imagem abaixo." }],
      language: "pt",
      optionLanguage: "en",
      provenance: generatedProvenance(),
      skillId: skill.id,
    });

    expect(created).toMatchObject([{ language: "pt" }]);
    expect(rejected).toMatchObject([{ index: 1 }]);
  });

  it("stores a question about a figure with its picture, leaving the picture's check to the caller, and a retried step stores no copies", async () => {
    mockUploads();
    const skill = await biologySkill();
    const provenance = generatedProvenance();
    const plain = generatedMultipleChoice();
    const pictured = generatedMultipleChoice({ context: FIGURE_CONTEXT, image: figure });

    mockImageScene(testScene({ focalObject: `a plant cell ${randomUUID()}` }));
    mockSearchTerms([]);
    mockDrawnImages([await drawTestImage(), await drawTestImage()]);

    const input = {
      format: "multipleChoice" as const,
      items: [plain, pictured],
      language: "pt",
      provenance,
      skillId: skill.id,
    };

    const { created, rejected, unchecked } = await createItems(input);

    expect(rejected).toStrictEqual([]);

    expect(checkLessonImage).not.toHaveBeenCalled();
    expect(unchecked).toStrictEqual([created[1]?.mediaAssetId]);

    const rows = await prisma.item.findMany({
      include: { mediaAsset: true },
      orderBy: { createdAt: "asc" },
      where: { id: { in: created.map((item) => item.id) } },
    });

    expect(
      rows.map((row) => [parseItemContent(row).content, row.mediaAsset?.palette]),
    ).toStrictEqual([
      [expect.objectContaining({ image: null, question: plain.question }), undefined],
      [expect.objectContaining({ image: figure, question: pictured.question }), "science"],
    ]);

    await createItems(input);

    await expect(prisma.item.count({ where: { runId: provenance.runId } })).resolves.toBe(2);
  });

  it("keeps a picture owing its check when the step that stored it fails before starting it and the retry reuses it", async () => {
    mockUploads();
    const skill = await biologySkill();
    const pictured = generatedMultipleChoice({ context: FIGURE_CONTEXT, image: figure });

    mockImageScene(testScene({ focalObject: `a plant cell ${randomUUID()}` }));
    mockSearchTerms([]);
    mockDrawnImages([await drawTestImage()]);

    const input = {
      format: "multipleChoice" as const,
      items: [pictured],
      language: "pt",
      provenance: generatedProvenance(),
      skillId: skill.id,
    };

    const stored = await createItems(input);
    const retried = await createItems(input);
    const assetId = stored.unchecked[0];

    expect(retried.created.map((item) => item.mediaAssetId)).toStrictEqual([assetId]);
    expect(retried.unchecked).toStrictEqual([]);

    await expect(
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: assetId } }),
    ).resolves.toMatchObject({ alt: figure.alt, checkOwedAt: expect.any(Date) });
  });

  it("leaves the check of a picture two questions drew at once to the one that stored it", async () => {
    mockUploads();
    const skill = await biologySkill();
    const pictured = generatedMultipleChoice({ context: FIGURE_CONTEXT, image: figure });

    mockImageScene(testScene({ focalObject: `a plant cell ${randomUUID()}` }));
    mockSearchTerms([]);
    mockDrawnImagesAtOnce([await drawTestImage(), await drawTestImage()]);

    const { created, unchecked } = await createItems({
      format: "multipleChoice",
      items: [pictured, { ...pictured }],
      language: "pt",
      provenance: generatedProvenance(),
      skillId: skill.id,
    });

    const [first, second] = created.map((item) => item.mediaAssetId);

    expect(second).toBe(first);
    expect(unchecked).toStrictEqual([first]);
  });

  it("leaves out a question whose picture can't be drawn instead of storing it bare", async () => {
    mockUploads();
    const skill = await skillFixture();
    const pictured = generatedMultipleChoice({ context: FIGURE_CONTEXT, image: figure });

    mockImageScene(testScene({ focalObject: `a plant cell ${randomUUID()}` }));
    mockSearchTerms([]);
    mockDrawnImages([await drawBlankImage(), await drawBlankImage()]);

    await expect(
      createItems({
        format: "multipleChoice",
        items: [pictured],
        language: "pt",
        provenance: generatedProvenance(),
        skillId: skill.id,
      }),
    ).resolves.toStrictEqual({
      created: [],
      rejected: [{ index: 0, problems: [expect.stringContaining("picture")] }],
      unchecked: [],
    });
  });

  it("leaves out a private skill's question about a figure, drawing nothing, while the private store isn't set up", async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "");
    mockUploads();
    const owner = await userFixture();
    const skill = await skillFixture({ ownerId: owner.id, visibility: "private" });
    const plain = generatedMultipleChoice();
    const pictured = generatedMultipleChoice({ context: FIGURE_CONTEXT, image: figure });
    const sceneSpy = mockImageScene(testScene({ focalObject: `a plant cell ${randomUUID()}` }));
    const drawSpy = mockDrawnImages([await drawTestImage()]);

    const result = await createItems({
      format: "multipleChoice",
      items: [plain, pictured],
      language: "pt",
      provenance: generatedProvenance(),
      skillId: skill.id,
    });

    expect(result.created).toHaveLength(1);

    expect(result.rejected).toStrictEqual([
      { index: 1, problems: [expect.stringContaining("picture")] },
    ]);

    expect(sceneSpy).not.toHaveBeenCalled();
    expect(drawSpy).not.toHaveBeenCalled();
    expect(put).not.toHaveBeenCalled();

    vi.unstubAllEnvs();
  });

  it("repairs what code can before storing: Markdown learners would see and an option written twice", async () => {
    const skill = await skillFixture();
    const [right, wrong] = generatedMultipleChoice().options;

    const items = [
      generatedMultipleChoice({
        context: "_Presidente: A audiência é aberta.\nMoradora: Escreveram aqui._",
      }),
      generatedMultipleChoice({ options: [right!, wrong!, { ...wrong!, text: "5,0" }] }),
    ];

    const { created, rejected } = await createItems({
      format: "multipleChoice",
      items,
      language: "pt",
      provenance: generatedProvenance(),
      skillId: skill.id,
    });

    expect(rejected).toStrictEqual([]);

    const stored = created.map((item) => parseItemContent(item).content);

    expect(stored[0]).toMatchObject({
      context: "Presidente: A audiência é aberta.\nMoradora: Escreveram aqui.",
    });

    expect(stored[1]).toMatchObject({
      options: expect.not.arrayContaining([expect.objectContaining({ text: "5,0" })]),
    });

    expect(stored[1]).toMatchObject({ options: [expect.anything(), expect.anything()] });
  });

  it("never stores what code can't repair: unfinished text, a question left with one option, or data the options miss", async () => {
    const skill = await skillFixture();
    const good = generatedMultipleChoice();
    const [right, wrong] = good.options;

    const items = [
      generatedMultipleChoice({ question: "[Insert the question here]" }),
      generatedMultipleChoice({ options: [right!, { ...wrong!, text: "5,0" }] }),
      generatedMultipleChoice({
        context: "| Sensor | mm |\n|---|---:|\n| A | 49,8 |\n| B | 50,0 |\n| C | 50,3 |",
        options: [
          { ...right!, text: "A" },
          { ...wrong!, text: "B" },
        ],
        question: "Which sensor reads closest to 50 mm?",
      }),
      good,
    ];

    const { created, rejected } = await createItems({
      format: "multipleChoice",
      items,
      language: "pt",
      provenance: generatedProvenance(),
      skillId: skill.id,
    });

    expect(created.map((item) => parseItemContent(item).content)).toStrictEqual([
      expect.objectContaining({ question: good.question }),
    ]);

    expect(rejected.map((entry) => entry.index)).toStrictEqual([0, 1, 2]);
    await expect(prisma.item.count({ where: { skillId: skill.id } })).resolves.toBe(1);
  });

  it("returns the stored items instead of copies when a workflow step retries, marking plans reading the skill once", async () => {
    const [skill, user] = await Promise.all([skillFixture(), userFixture()]);
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id, sourceSkillIds: [skill.id] });
    const provenance = generatedProvenance();
    const items = [generatedTypedItem(), generatedTypedItem({ question: "Another question?" })];

    const params = {
      format: "typed" as const,
      items,
      language: "en",
      provenance,
      skillId: skill.id,
    };

    const first = await createItems(params);
    const retry = await createItems(params);

    expect(retry.created.map((item) => item.id)).toStrictEqual(
      first.created.map((item) => item.id),
    );

    await expect(prisma.item.count({ where: { skillId: skill.id } })).resolves.toBe(2);

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      sourceVersion: plan.sourceVersion + 1,
    });
  });

  it("stores each format one run wrote for a skill, and still no copies on a retry", async () => {
    const skill = await skillFixture();
    const provenance = generatedProvenance();
    const shared = { language: "en", provenance, skillId: skill.id };

    const choice = {
      ...shared,
      format: "multipleChoice" as const,
      items: [generatedMultipleChoice()],
    };

    const typed = { ...shared, format: "typed" as const, items: [generatedTypedItem()] };

    await createItems(choice);
    const stored = await createItems(typed);
    const retried = await createItems(typed);

    expect(stored.created).toHaveLength(1);

    expect(retried.created.map((item) => item.id)).toStrictEqual(
      stored.created.map((item) => item.id),
    );

    const formats = await prisma.item.findMany({
      select: { format: true },
      where: { skillId: skill.id },
    });

    expect(formats.map((item) => item.format).toSorted()).toStrictEqual([
      "multipleChoice",
      "typed",
    ]);
  });

  it("stores a run's one-pick and select-all questions for a skill apart, and no copies on a retry", async () => {
    const skill = await skillFixture();
    const shared = { language: "en", provenance: generatedProvenance(), skillId: skill.id };

    const selectAll = {
      ...shared,
      format: "multipleChoice" as const,
      items: [
        generatedMultipleChoice({
          options: [
            evenOption("2", true),
            evenOption("4", true),
            evenOption("5", false),
            evenOption("9", false),
          ],
          question: "Which of these numbers are even?",
        }),
      ],
      select: "all" as const,
    };

    const quick = await createItems({
      ...shared,
      format: "multipleChoice",
      items: [generatedMultipleChoice()],
    });

    const stored = await createItems(selectAll);
    const retried = await createItems(selectAll);

    expect(stored.created).toHaveLength(1);
    expect(stored.created[0]?.id).not.toBe(quick.created[0]?.id);

    expect(retried.created.map((item) => item.id)).toStrictEqual(
      stored.created.map((item) => item.id),
    );

    const selects = await prisma.item.findMany({
      select: { content: true },
      where: { skillId: skill.id },
    });

    expect(
      selects
        .map(({ content }) => String((content as { select: unknown }).select))
        .toSorted((first, second) => first.localeCompare(second)),
    ).toStrictEqual(["1", "all"]);
  });
});
