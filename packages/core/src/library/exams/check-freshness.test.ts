import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { servePage } from "../../_test-utils/served-pages";
import { mockDecision, uniqueWord } from "../identity/_test-utils/identity-mocks";
import { getSourceValidUntil } from "../sources/freshness-schedule";
import { hashPreviousReading } from "../sources/parse-document";
import { findStoredResearchSources } from "../sources/stored-research-sources";
import { storeWebSource } from "../sources/web-sources";
import { blueprintStructure } from "./_test-utils/exam-structure";
import { examEditionSchema } from "./blueprint-contract";
import { checkFreshness } from "./check-freshness";
import { EMPTY_BLUEPRINT_CONTENT } from "./empty-blueprint-content";

const NOW = new Date("2026-09-26T12:00:00.000Z");

function daysFromNow(days: number) {
  return new Date(NOW.getTime() + days * MS_PER_DAY);
}

async function examWithLearner({
  examDate,
  registrationEndsAt = null,
  targetDate = null,
}: {
  examDate: Date | null;
  registrationEndsAt?: Date | null;
  targetDate?: Date | null;
}) {
  servePage("<p>A prova terá 50 questões.</p>", "text/html");

  const source = await storeWebSource({
    kind: "official",
    language: "pt",
    publisher: null,
    title: "Edital",
    topic: "exam",
    url: `https://example.gov.br/${randomUUID()}`,
  });

  const blueprint = await examBlueprintFixture({
    edition: {
      ...EMPTY_BLUEPRINT_CONTENT.edition,
      questionCount: 50,
      sourceHash: source.contentHash,
      year: 2026,
    },
    examDate,
    registrationEndsAt,
    sourceId: source.id,
    structure: blueprintStructure(),
  });

  const user = await userFixture();
  await goalFixture({ examBlueprintId: blueprint.id, kind: "exam", targetDate, userId: user.id });

  return { blueprint, source };
}

async function productReleasesPage({ releasesHash }: { releasesHash?: string } = {}) {
  const source = await storeWebSource({
    kind: "official",
    language: "en",
    publisher: null,
    title: "Releases",
    topic: "product",
    url: `https://product.example/${randomUUID()}/releases`,
  });

  const brand = await brandFixture();

  const product = await productFixture({
    organizationId: brand.id,
    releasesHash: releasesHash ?? source.contentHash,
    releasesSourceId: source.id,
  });

  const course = await courseFixture({ organizationId: brand.id, productId: product.id });
  return { course, product, source };
}

async function linkSourceToGoal(sourceId: string) {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });

  await learnerSourceFixture({ goalId: goal.id, origin: "research", sourceId, userId: user.id });
}

describe(checkFreshness, () => {
  it("checks tomorrow while registration is open, without a model when nothing changed", async () => {
    const { blueprint } = await examWithLearner({
      examDate: daysFromNow(60),
      registrationEndsAt: daysFromNow(10),
    });

    const check = await checkFreshness({
      now: NOW,
      target: { examBlueprintId: blueprint.id, kind: "exam" },
    });

    expect(check).toStrictEqual({
      blueprintUpdate: null,
      editionCheck: null,
      examDays: null,
      nextCheckAt: daysFromNow(1).toISOString(),
      nextNotice: null,
      releasesUpdate: null,
      sourceChange: null,
      status: "scheduled",
    });

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(stored.nextCheckAt).toStrictEqual(daysFromNow(1));
  });

  it("asks for the organizer's days every week while a shared exam has none", async () => {
    const { blueprint } = await examWithLearner({ examDate: null });

    await expect(
      checkFreshness({ now: NOW, target: { examBlueprintId: blueprint.id, kind: "exam" } }),
    ).resolves.toMatchObject({
      examDays: { examBlueprintId: blueprint.id },
      nextCheckAt: daysFromNow(7).toISOString(),
      status: "scheduled",
    });
  });

  it("asks for a blueprint update when the notice changed", async () => {
    const { blueprint } = await examWithLearner({ examDate: daysFromNow(90) });
    servePage("<p>A prova terá 60 questões.</p>", "text/html");

    const check = await checkFreshness({
      now: NOW,
      target: { examBlueprintId: blueprint.id, kind: "exam" },
    });

    expect(check).toMatchObject({
      blueprintUpdate: { examBlueprintId: blueprint.id },
      editionCheck: null,
      nextCheckAt: daysFromNow(7).toISOString(),
      status: "scheduled",
    });
  });

  it.each(["kept", "missing"])(
    "only carries a reading and a set-aside decision across a verified scan upgrade (copy %s)",
    async (copy) => {
      const { blueprint, source } = await examWithLearner({ examDate: daysFromNow(90) });

      const bytes = await readFile(
        new URL("../sources/_test-fixtures/typed-with-scan.pdf", import.meta.url),
      );

      const contentHash = await hashPreviousReading({
        document: { bytes, contentType: "application/pdf" },
        topic: "exam",
        version: 2,
      });

      await db
        .update(tables.sources)
        .set({ contentHash, mimeType: "application/pdf", readVersion: 2 })
        .where(eq(tables.sources.id, source.id));

      const edition = examEditionSchema.parse(blueprint.edition);

      await db
        .update(tables.examBlueprints)
        .set({ edition: { ...edition, sourceHash: contentHash } })
        .where(eq(tables.examBlueprints.id, blueprint.id));

      const other = await examBlueprintFixture({
        edition: {
          ...edition,
          setAside: { checkedAt: NOW.toISOString(), problems: [], sourceHash: contentHash },
        },
        sourceId: source.id,
      });

      keepPrivateBlobsInMemory(
        copy === "kept"
          ? {
              [`public-sources/${source.id}/${contentHash}`]: {
                bytes,
                contentType: "application/pdf",
              },
            }
          : {},
      );

      const download = Buffer.from(bytes);

      if (copy === "missing") {
        download.set([255, 0, 0, 255], bytes.indexOf(Buffer.from([0, 255, 255, 0])));
      }

      servePage(download, "application/pdf");

      const target = { examBlueprintId: blueprint.id, kind: "exam" } as const;
      const blueprintUpdate = copy === "kept" ? null : { examBlueprintId: blueprint.id };

      await expect(checkFreshness({ now: NOW, target })).resolves.toMatchObject({
        blueprintUpdate,
      });

      const saved = foundRow(await db.query.sources.findFirst({ where: { id: source.id } }));

      expect(saved.contentHash).not.toBe(contentHash);

      const kept = foundRow(await db.query.examBlueprints.findFirst({ where: { id: other.id } }));

      expect(kept.edition).toMatchObject({
        setAside: { sourceHash: copy === "kept" ? saved.contentHash : contentHash },
        sourceHash: edition.sourceHash,
      });

      await expect(checkFreshness({ now: NOW, target })).resolves.toMatchObject({
        blueprintUpdate,
      });
    },
  );

  it("doesn't ask again for a notice version whose reading was set aside", async () => {
    const { blueprint, source } = await examWithLearner({ examDate: daysFromNow(90) });
    servePage("<p>A prova terá 60 questões.</p>", "text/html");
    const target = { examBlueprintId: blueprint.id, kind: "exam" } as const;

    await checkFreshness({ now: NOW, target });

    const { contentHash } = foundRow(
      await db.query.sources.findFirst({ where: { id: source.id } }),
    );

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    const edition = examEditionSchema.parse(stored.edition);
    const problem = { kind: "wholeExamSubjects" as const, subjects: ["A", "B"], total: 60 };

    await db
      .update(tables.examBlueprints)
      .set({
        edition: {
          ...edition,
          setAside: { checkedAt: NOW.toISOString(), problems: [problem], sourceHash: contentHash },
        },
      })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    await expect(checkFreshness({ now: NOW, target })).resolves.toMatchObject({
      blueprintUpdate: null,
      editionCheck: null,
      status: "scheduled",
    });
  });

  it("keeps the loop and checks tomorrow when the board's site is down", async () => {
    const { blueprint } = await examWithLearner({ examDate: daysFromNow(90) });

    vi.mocked(fetch).mockRejectedValue(new Error("ECONNRESET"));

    const check = await checkFreshness({
      now: NOW,
      target: { examBlueprintId: blueprint.id, kind: "exam" },
    });

    expect(check).toMatchObject({
      blueprintUpdate: null,
      editionCheck: null,
      nextCheckAt: daysFromNow(1).toISOString(),
      status: "scheduled",
    });
  });

  it("stops once the exam has passed and clears the next check", async () => {
    const { blueprint } = await examWithLearner({ examDate: daysFromNow(-3) });

    await expect(
      checkFreshness({ now: NOW, target: { examBlueprintId: blueprint.id, kind: "exam" } }),
    ).resolves.toStrictEqual({ reason: "examPassed", status: "stopped" });

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(stored.nextCheckAt).toBeNull();
  });

  it("looks for the next notice and its days every week while learners prepare for a later edition", async () => {
    const { blueprint } = await examWithLearner({
      examDate: daysFromNow(-60),
      targetDate: daysFromNow(300),
    });

    await expect(
      checkFreshness({ now: NOW, target: { examBlueprintId: blueprint.id, kind: "exam" } }),
    ).resolves.toStrictEqual({
      blueprintUpdate: null,
      editionCheck: null,
      examDays: { examBlueprintId: blueprint.id },
      nextCheckAt: daysFromNow(7).toISOString(),
      nextNotice: { examBlueprintId: blueprint.id },
      releasesUpdate: null,
      sourceChange: null,
      status: "scheduled",
    });

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(stored.nextCheckAt).toStrictEqual(daysFromNow(7));
  });

  it("stops when nobody studies the exam anymore", async () => {
    const { blueprint } = await examWithLearner({ examDate: daysFromNow(90) });

    await db
      .update(tables.goals)
      .set({ status: "completed" })
      .where(eq(tables.goals.examBlueprintId, blueprint.id));

    await expect(
      checkFreshness({ now: NOW, target: { examBlueprintId: blueprint.id, kind: "exam" } }),
    ).resolves.toStrictEqual({ reason: "noLearners", status: "stopped" });

    const stored = foundRow(
      await db.query.examBlueprints.findFirst({ where: { id: blueprint.id } }),
    );

    expect(stored.nextCheckAt).toBeNull();
  });

  it("stops when the exam's notice was an upload with nothing to fetch", async () => {
    const user = await userFixture();
    const source = await sourceFixture({ kind: "upload", url: null });

    const blueprint = await examBlueprintFixture({
      examDate: daysFromNow(30),
      sourceId: source.id,
    });

    await goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId: user.id });

    await expect(
      checkFreshness({ now: NOW, target: { examBlueprintId: blueprint.id, kind: "exam" } }),
    ).resolves.toStrictEqual({ reason: "noUrl", status: "stopped" });
  });

  it("renews an expired unchanged law for the next check and for reuse", async () => {
    const name = uniqueWord();
    const topic = "regulation";

    const request = {
      country: "BR",
      language: "pt",
      name,
      publisher: null,
      searchTerms: [name],
      topic,
    } as const;

    servePage(
      `<p>${"Art. 1º A autoridade deve publicar o relatório anual de fiscalização. ".repeat(4)}</p>`,
      "text/html",
    );

    const source = await storeWebSource({
      kind: "official",
      language: request.language,
      publisher: null,
      title: name,
      topic,
      url: `https://www.planalto.gov.br/${randomUUID()}`,
    });

    await linkSourceToGoal(source.id);

    await db
      .update(tables.sources)
      .set({ validUntil: new Date(Date.now() - MS_PER_DAY) })
      .where(eq(tables.sources.id, source.id));

    mockDecision(source.id);

    await expect(findStoredResearchSources(request)).resolves.toStrictEqual([]);

    const check = await checkFreshness({ target: { kind: "source", sourceId: source.id } });
    const stored = foundRow(await db.query.sources.findFirst({ where: { id: source.id } }));
    const validUntil = getSourceValidUntil({ fetchedAt: stored.fetchedAt, topic });

    expect(stored).toMatchObject({ nextCheckAt: validUntil, validUntil });

    expect(check).toMatchObject({
      nextCheckAt: validUntil.toISOString(),
      sourceChange: null,
      status: "scheduled",
    });

    await expect(findStoredResearchSources(request)).resolves.toStrictEqual([source.id]);
  });

  it("reports what changed in a source learners rely on", async () => {
    servePage("<p>Alíquota de 15%.</p>", "text/html");

    const source = await storeWebSource({
      kind: "official",
      language: "pt",
      publisher: null,
      title: "Lei",
      topic: "regulation",
      url: `https://www.planalto.gov.br/${randomUUID()}`,
    });

    await linkSourceToGoal(source.id);

    servePage("<p>Alíquota de 17%.</p>", "text/html");

    const check = await checkFreshness({
      now: NOW,
      target: { kind: "source", sourceId: source.id },
    });

    expect(check).toMatchObject({
      blueprintUpdate: null,
      editionCheck: null,
      sourceChange: {
        change: "- Alíquota de 15%.\n+ Alíquota de 17%.",
        language: "pt",
        previousHash: source.contentHash,
        sourceId: source.id,
      },
      status: "scheduled",
    });
  });

  it("asks for a product's releases to be read when its releases page changed, never a notice", async () => {
    servePage("<p>Version 1 is out.</p>", "text/html");
    const [{ course, source }, user] = await Promise.all([productReleasesPage(), userFixture()]);
    await goalFixture({ primaryCourseId: course.id, userId: user.id });

    servePage("<p>Version 2 is out.</p>", "text/html");

    await expect(
      checkFreshness({ now: NOW, target: { kind: "source", sourceId: source.id } }),
    ).resolves.toMatchObject({
      releasesUpdate: { productIds: [course.productId] },
      sourceChange: null,
      status: "scheduled",
    });
  });

  it("reads the releases again when an earlier check saved the new page but didn't read it", async () => {
    servePage("<p>Version 2 is out.</p>", "text/html");

    const [{ product, source }, user] = await Promise.all([
      productReleasesPage({ releasesHash: "read-before" }),
      userFixture(),
    ]);

    await goalFixture({ productId: product.id, userId: user.id });

    await expect(
      checkFreshness({ now: NOW, target: { kind: "source", sourceId: source.id } }),
    ).resolves.toMatchObject({ releasesUpdate: { productIds: [product.id] }, status: "scheduled" });
  });

  it("reads a read releases page's product again while its newest release's own page is due", async () => {
    servePage("<p>Version 1.0 and version 2.0.</p>", "text/html");
    const [{ product, source }, user] = await Promise.all([productReleasesPage(), userFixture()]);
    await goalFixture({ productId: product.id, userId: user.id });

    const [, newest] = await Promise.all(
      ["1.0", "2.0"].map((version) =>
        productReleaseFixture({ name: `Test Product ${version}`, productId: product.id, version }),
      ),
    );

    const check = () =>
      checkFreshness({ now: NOW, target: { kind: "source", sourceId: source.id } });

    await expect(check()).resolves.toMatchObject({ releasesUpdate: { productIds: [product.id] } });

    await db
      .update(tables.productReleases)
      .set({ pageSearchedAt: NOW })
      .where(eq(tables.productReleases.id, newest?.id ?? ""));

    await expect(check()).resolves.toMatchObject({ releasesUpdate: null });
  });

  it("asks only for the products with active learners when several share the docs page it checks", async () => {
    servePage("<p>Version 1.0 and version 2.0.</p>", "text/html");

    const docs = await storeWebSource({
      kind: "official",
      language: "en",
      publisher: null,
      title: "Docs",
      topic: "product",
      url: `https://product.example/${randomUUID()}/docs`,
    });

    const brand = await brandFixture();

    const [active, paused] = await Promise.all(
      ["Active App", "Dormant App"].map((name) =>
        productFixture({
          docsSourceId: docs.id,
          name,
          organizationId: brand.id,
          websiteSourceId: docs.id,
        }),
      ),
    );

    await Promise.all(
      [active, paused].flatMap((product) =>
        ["1.0", "2.0"].map((version) =>
          productReleaseFixture({
            name: `${product?.name} ${version}`,
            productId: product?.id ?? "",
            version,
          }),
        ),
      ),
    );

    const [learner, pausedLearner] = await Promise.all([userFixture(), userFixture()]);

    await Promise.all([
      goalFixture({ productId: active?.id, userId: learner.id }),
      goalFixture({ productId: paused?.id, status: "paused", userId: pausedLearner.id }),
    ]);

    await expect(
      checkFreshness({ now: NOW, target: { kind: "source", sourceId: docs.id } }),
    ).resolves.toMatchObject({ releasesUpdate: { productIds: [active?.id] }, status: "scheduled" });
  });

  it("keeps checking a guideline a lesson is written from, and searches for a newer edition after 30 days", async () => {
    const name = uniqueWord();

    servePage(
      "<p>Recurrent pregnancy loss: a committee opinion. Pregnancy loss is defined as two losses.</p>",
      "text/html",
    );

    const source = await storeWebSource({
      kind: "official",
      language: "en",
      publisher: "ASRM",
      title: "Recurrent pregnancy loss: a committee opinion",
      topic: "guideline",
      url: `https://www.asrm.org/${randomUUID()}`,
    });

    const lesson = await libraryLessonFixture();

    const searchPlan = {
      officialDomains: ["asrm.org"],
      queries: [`asrm ${name}`],
      searchTerms: [name],
    };

    await Promise.all([
      db
        .insert(tables.lessonSources)
        .values({ articles: [], lessonId: lesson.id, sourceId: source.id }),
      db
        .insert(tables.sourceLookups)
        .values({
          checkedAt: new Date(NOW.getTime() - 31 * MS_PER_DAY),
          issuer: "asrm",
          kind: "guideline",
          language: "en",
          name,
          searchPlan,
          sourceId: source.id,
        }),
    ]);

    await expect(
      checkFreshness({ now: NOW, target: { kind: "source", sourceId: source.id } }),
    ).resolves.toMatchObject({
      editionCheck: { issuer: "asrm", kind: "guideline", language: "en", name, ...searchPlan },
      status: "scheduled",
    });
  });

  it("stops checking an edition a newer one replaced", async () => {
    const [next, lesson] = await Promise.all([sourceFixture(), libraryLessonFixture()]);

    const replaced = await sourceFixture({
      replacedById: next.id,
      url: `https://www.asrm.org/${randomUUID()}`,
    });

    await db
      .insert(tables.lessonSources)
      .values({ articles: [], lessonId: lesson.id, sourceId: replaced.id });

    await expect(
      checkFreshness({ now: NOW, target: { kind: "source", sourceId: replaced.id } }),
    ).resolves.toStrictEqual({ reason: "replaced", status: "stopped" });
  });

  it("stops checking a source nobody studies", async () => {
    const source = await sourceFixture();

    await expect(
      checkFreshness({ now: NOW, target: { kind: "source", sourceId: source.id } }),
    ).resolves.toStrictEqual({ reason: "noLearners", status: "stopped" });
  });
});
