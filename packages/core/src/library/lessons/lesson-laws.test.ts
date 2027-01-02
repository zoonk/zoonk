import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { brandFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { temperatureSpec } from "../quality/_test-utils/written-lessons";
import { getSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { loadLessonDocuments } from "./_utils/lesson-sources";
import { linkLessonSources, loadLessonLawsInput, replanUnsourcedLesson } from "./lesson-laws";

vi.mock(import("../exams/freshness-checks"), async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, scheduleFreshnessChecks: vi.fn(actual.scheduleFreshnessChecks) };
});

const CONFLICT_OF_INTEREST_ARTICLES = [
  "Art. 3º Para os fins desta Lei, considera-se:",
  "I - conflito de interesses: a situação gerada pelo confronto entre interesses públicos e privados, que possa comprometer o interesse coletivo ou influenciar, de maneira imprópria, o desempenho da função pública; e",
  "II - informação privilegiada: a que diz respeito a assuntos sigilosos ou aquela relevante ao processo de decisão no âmbito do Poder Executivo federal que tenha repercussão econômica ou financeira e que não seja de amplo conhecimento público.",
  "Art. 4º O ocupante de cargo ou emprego no Poder Executivo federal deve agir de modo a prevenir ou a impedir possível conflito de interesses e a resguardar informação privilegiada.",
  "§ 1º No caso de dúvida sobre como prevenir ou impedir situações que configurem conflito de interesses, o agente público deverá consultar a Comissão de Ética Pública, criada no âmbito do Poder Executivo federal, ou a Controladoria-Geral da União, conforme o disposto no parágrafo único do art. 8º desta Lei.",
  "§ 2º A ocorrência de conflito de interesses independe da existência de lesão ao patrimônio público, bem como do recebimento de qualquer vantagem ou ganho pelo agente público ou por terceiro.",
  "Art. 5º Configura conflito de interesses no exercício de cargo ou emprego no âmbito do Poder Executivo federal:",
  "I - divulgar ou fazer uso de informação privilegiada, em proveito próprio ou de terceiro, obtida em razão das atividades exercidas;",
];

/** Lei 12.813/2013 with enough other articles that the lesson can't read all of it. */
function conflictOfInterestLaw(): string {
  const others = Array.from(
    { length: 40 },
    (_, index) =>
      `Art. ${index + 6}. O agente público observará as regras de conduta e de transparência ${"previstas nesta Lei e em seu regulamento, ".repeat(6)}`,
  );

  return [
    "LEI Nº 12.813, DE 16 DE MAIO DE 2013",
    "Art. 1º As situações que configuram conflito de interesses envolvendo ocupantes de cargo ou emprego no âmbito do Poder Executivo federal regem-se pelo disposto nesta Lei.",
    "Art. 2º Submetem-se ao regime desta Lei os ocupantes dos cargos de Ministro de Estado.",
    ...CONFLICT_OF_INTEREST_ARTICLES,
    ...others,
  ].join("\n");
}

function filler(topic: string): string {
  return Array.from(
    { length: 40 },
    () => `Background on ${topic} that the lesson doesn't need.`,
  ).join(" ");
}

function guidelineEdition(definition: string) {
  return sourceFixture({
    extractedText: `Definition. Recurrent pregnancy loss: ${definition}`,
    language: "en",
    mimeType: "text/html",
    structure: { images: 0, pages: null, topic: "guideline" },
    title: `Recurrent pregnancy loss: a committee opinion ${randomUUID()}`,
  });
}

const PROMPT = {
  chapterTitle: "Ética no serviço público",
  courseTitle: "Ética e conduta na administração pública",
  isPrivate: false,
  language: "pt",
  lessonDescription:
    "Quando um agente público tem conflito de interesses e o que fazer em caso de dúvida.",
  lessonTitle: "Imparcialidade e conflito de interesses",
  skills: ["Reconhecer conflito de interesses mesmo sem prejuízo ao erário"],
};

describe(linkLessonSources, () => {
  it("gives the lesson a picked article whole, its caput and every paragraph", async () => {
    const [lesson, law] = await Promise.all([
      libraryLessonFixture({ language: "pt" }),
      sourceFixture({
        extractedText: conflictOfInterestLaw(),
        language: "pt",
        mimeType: "text/html",
        structure: { images: 0, pages: null, topic: "regulation" },
        title: "Lei nº 12.813, de 16 de maio de 2013",
      }),
    ]);

    expect(conflictOfInterestLaw().length).toBeGreaterThan(12_000);

    await linkLessonSources({
      lessonId: lesson.id,
      prompt: PROMPT,
      sources: [
        { articles: ["Art. 4º"], searchTerms: ["conflito de interesses"], sourceId: law.id },
      ],
    });

    const link = foundRow(
      await db.query.lessonSources.findFirst({ where: { lessonId: lesson.id, sourceId: law.id } }),
    );

    expect(link.articles).toContain("Art. 4º");

    const { sources } = await loadLessonDocuments({
      chapterId: null,
      courseId: null,
      lessonId: lesson.id,
      query: "",
    });

    const article = sources.find((page) => page.title.endsWith(", Art. 4º"));

    expect(article?.text).toBe(CONFLICT_OF_INTEREST_ARTICLES.slice(3, 6).join("\n"));
    expect(sources.every((page) => page.sourceId === law.id)).toBe(true);

    expect(
      sources.reduce((size, page) => size + page.text.length + page.title.length, 0),
    ).toBeLessThanOrEqual(12_000);
  });

  it("finds the article the lesson is about by its terms when no article is picked", async () => {
    const [lesson, law] = await Promise.all([
      libraryLessonFixture({ language: "pt" }),
      sourceFixture({
        extractedText: conflictOfInterestLaw(),
        language: "pt",
        structure: { images: 0, pages: null, topic: "regulation" },
        title: "Lei nº 12.813, de 16 de maio de 2013",
      }),
    ]);

    await linkLessonSources({
      lessonId: lesson.id,
      prompt: PROMPT,
      sources: [{ articles: [], searchTerms: ["conflito de interesses"], sourceId: law.id }],
    });

    const link = foundRow(
      await db.query.lessonSources.findFirst({ where: { lessonId: lesson.id, sourceId: law.id } }),
    );

    expect(link.articles).toStrictEqual(expect.arrayContaining(["Art. 3º", "Art. 4º", "Art. 5º"]));
  });

  it("reads a guideline's section with the lesson's terms and the section after it", async () => {
    const sections = [
      ...Array.from({ length: 6 }, (_, index) => filler(`history ${index}`)),
      `Definition. Recurrent pregnancy loss is two or more pregnancy losses. ${filler("terms")}`,
      `Any case confirmed by urine or serum hCG counts. Ultrasound or tissue confirmation is not required. ${filler("wording")}`,
      ...Array.from({ length: 6 }, (_, index) => filler(`treatment ${index}`)),
    ];

    const [lesson, guideline] = await Promise.all([
      libraryLessonFixture({ language: "pt" }),
      sourceFixture({
        extractedText: sections.join("\n\n"),
        language: "en",
        mimeType: "text/html",
        structure: { images: 0, pages: null, topic: "guideline" },
        title: "Recurrent pregnancy loss: a committee opinion (2026)",
      }),
    ]);

    await linkLessonSources({
      lessonId: lesson.id,
      prompt: PROMPT,
      sources: [
        {
          articles: [],
          searchTerms: ["recurrent pregnancy loss definition"],
          sourceId: guideline.id,
        },
      ],
    });

    const link = foundRow(
      await db.query.lessonSources.findFirst({
        where: { lessonId: lesson.id, sourceId: guideline.id },
      }),
    );

    expect(link.searchTerms).toStrictEqual(["recurrent pregnancy loss definition"]);

    const { sources } = await loadLessonDocuments({
      chapterId: null,
      courseId: null,
      lessonId: lesson.id,
      query: PROMPT.lessonTitle,
    });

    const text = sources.map((page) => page.text).join("\n");

    expect(text).toContain("two or more pregnancy losses");
    expect(text).toContain("Ultrasound or tissue confirmation is not required.");
  });

  it("reads a guideline's new definition after it is revised in place with a page before it", async () => {
    const history = Array.from({ length: 6 }, (_, index) => filler(`history ${index}`));
    const treatment = Array.from({ length: 6 }, (_, index) => filler(`treatment ${index}`));

    const [lesson, guideline] = await Promise.all([
      libraryLessonFixture({ language: "pt" }),
      sourceFixture({
        extractedText: [
          ...history,
          `Definition. Recurrent pregnancy loss is two or more failed clinical pregnancies. ${filler("terms")}`,
          ...treatment,
        ].join("\n\n"),
        language: "en",
        mimeType: "text/html",
        structure: { images: 0, pages: null, topic: "guideline" },
        title: "Recurrent pregnancy loss: a committee opinion",
      }),
    ]);

    await linkLessonSources({
      lessonId: lesson.id,
      prompt: PROMPT,
      sources: [
        {
          articles: [],
          searchTerms: ["recurrent pregnancy loss definition"],
          sourceId: guideline.id,
        },
      ],
    });

    await db
      .update(tables.sources)
      .set({
        extractedText: [
          ...history,
          filler("scope"),
          filler("methods"),
          `Definition. Recurrent pregnancy loss is two or more pregnancy losses confirmed by hCG. ${filler("terms")}`,
          ...treatment,
        ].join("\n\n"),
      })
      .where(eq(tables.sources.id, guideline.id));

    const { sources } = await loadLessonDocuments({
      chapterId: null,
      courseId: null,
      lessonId: lesson.id,
      query: PROMPT.lessonTitle,
    });

    expect(sources.map((page) => page.text).join("\n")).toContain(
      "two or more pregnancy losses confirmed by hCG",
    );
  });

  it("links the newer edition when it replaces the found one while the lesson links it", async () => {
    const [lesson, old, next] = await Promise.all([
      libraryLessonFixture({ language: "pt" }),
      guidelineEdition("two failed clinical pregnancies seen on ultrasound."),
      guidelineEdition("two pregnancy losses confirmed by hCG."),
    ]);

    const replacing = Promise.withResolvers<null>();
    const replaced = Promise.withResolvers<null>();

    const uncommittedReplacement = db.transaction(async (tx) => {
      await tx
        .update(tables.sources)
        .set({ replacedById: next.id })
        .where(eq(tables.sources.id, old.id));

      replaced.resolve(null);
      await replacing.promise;
    });

    await replaced.promise;

    const linking = linkLessonSources({
      lessonId: lesson.id,
      prompt: PROMPT,
      sources: [
        { articles: [], searchTerms: ["recurrent pregnancy loss definition"], sourceId: old.id },
      ],
    });

    await Promise.race([linking, delay(300)]);
    replacing.resolve(null);
    await Promise.all([uncommittedReplacement, linking]);

    const links = await db.query.lessonSources.findMany({ where: { lessonId: lesson.id } });

    expect(links.map((link) => link.sourceId)).toStrictEqual([next.id]);
  });

  it("links no law whose change checks couldn't be scheduled, so the next attempt links it again", async () => {
    const [lesson, law] = await Promise.all([
      libraryLessonFixture({ language: "pt" }),
      sourceFixture({
        extractedText: conflictOfInterestLaw(),
        language: "pt",
        mimeType: "text/html",
        nextCheckAt: null,
        structure: { images: 0, pages: null, topic: "regulation" },
        title: "Lei nº 12.813, de 16 de maio de 2013",
      }),
    ]);

    vi.mocked(scheduleFreshnessChecks).mockRejectedValueOnce(new Error("database unavailable"));

    await expect(
      linkLessonSources({
        lessonId: lesson.id,
        prompt: PROMPT,
        sources: [{ articles: ["Art. 4º"], searchTerms: [], sourceId: law.id }],
      }),
    ).rejects.toThrow("database unavailable");

    await expect(
      db.$count(tables.lessonSources, eq(tables.lessonSources.lessonId, lesson.id)),
    ).resolves.toBe(0);
  });
});

describe(loadLessonLawsInput, () => {
  it("does not start fresh law research for a second take", async () => {
    const secondTake = await libraryLessonFixture({
      identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: randomUUID() }),
      title: "Imparcialidade e conflito de interesses",
    });

    await expect(loadLessonLawsInput(secondTake.id)).resolves.toBeNull();
  });

  it("never asks about a language, product or material lesson, or one with its laws", async () => {
    const [owner, brand, law] = await Promise.all([userFixture(), brandFixture(), sourceFixture()]);
    const product = await productFixture({ organizationId: brand.id });

    const productCourse = await courseFixture({ productId: product.id });
    const productChapter = await libraryChapterFixture({ homeCourseId: productCourse.id });

    const [language, productLesson, materialLesson, linked] = await Promise.all([
      libraryLessonFixture({ targetLanguage: "es" }),
      libraryLessonFixture({ homeChapterId: productChapter.id }),
      libraryLessonFixture({ ownerId: owner.id, visibility: "private" }),
      libraryLessonFixture(),
    ]);

    const goal = await goalFixture({ userId: owner.id });
    const plan = await planFixture({ goalId: goal.id });

    const upload = await sourceFixture({
      extractedText: "Minhas anotações de aula",
      kind: "upload",
      ownerId: owner.id,
      visibility: "private",
    });

    await Promise.all([
      planItemFixture({ lessonId: materialLesson.id, planId: plan.id }),
      learnerSourceFixture({
        goalId: goal.id,
        origin: "upload",
        sourceId: upload.id,
        userId: owner.id,
      }),
      db
        .insert(tables.lessonSources)
        .values({ articles: [], lessonId: linked.id, sourceId: law.id }),
    ]);

    const inputs = await Promise.all(
      [language, productLesson, materialLesson, linked].map((lesson) =>
        loadLessonLawsInput(lesson.id),
      ),
    );

    expect(inputs).toStrictEqual([null, null, null, null]);

    await db
      .update(tables.sources)
      .set({ extractedText: "\f[illegible]\f", mimeType: "application/pdf", readState: "read" })
      .where(eq(tables.sources.id, upload.id));

    await expect(loadLessonLawsInput(materialLesson.id)).resolves.not.toBeNull();
  });
});

describe(replanUnsourcedLesson, () => {
  it("plans a lesson planned from memory again once, before anything is written from it", async () => {
    const lesson = await libraryLessonFixture({
      spec: { ...temperatureSpec(), plannedAt: "2026-11-08T16:38:57.438Z" },
      specRunId: "old-run",
      specStatus: "completed",
    });

    await expect(replanUnsourcedLesson(lesson.id)).resolves.toBe(true);

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ specRunId: null, specStatus: "pending" });

    await expect(replanUnsourcedLesson(lesson.id)).resolves.toBe(false);
  });

  it("never plans again a sourced plan or a lesson with screens", async () => {
    const [sourced, written] = await Promise.all([
      libraryLessonFixture({
        spec: { ...temperatureSpec(), sourcedProvisions: true },
        specStatus: "completed",
      }),
      libraryLessonFixture({ spec: temperatureSpec(), specStatus: "completed" }),
    ]);

    await libraryStepFixture({ lessonId: written.id });

    await expect(
      Promise.all([replanUnsourcedLesson(sourced.id), replanUnsourcedLesson(written.id)]),
    ).resolves.toStrictEqual([false, false]);
  });
});
