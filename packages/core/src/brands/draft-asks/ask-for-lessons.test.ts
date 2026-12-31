import { randomUUID } from "node:crypto";
import { db, foundRow, inArray, matching, tables } from "@zoonk/db";
import { type BrandDocumentAudience } from "@zoonk/db/enums";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { readLessonStates } from "../courses/_utils/read-lesson-states";
import { askForDraft } from "./ask-for-draft";
import { askForLessons } from "./ask-for-lessons";
import { failDraftAsk } from "./draft-work";

vi.mock("../../follow-ups/follow-up-starter", { spy: true });

async function sourceOf(organizationId: string) {
  return foundRow(
    await db
      .insert(tables.sources)
      .values({
        contentHash: randomUUID(),
        extractedText: "Press Send.",
        fetchedAt: new Date(),
        identityKey: randomUUID(),
        kind: "official",
        language: "en",
        organizationId,
        title: "Send an invoice",
      })
      .returning(),
  );
}

/** A course whose lessons nobody wrote, each with its page. */
async function suggestedCourse(organizationId: string) {
  const [source, product] = await Promise.all([
    sourceOf(organizationId),
    productFixture({ organizationId }),
  ]);

  const { course, lessons } = await pageCourseFixture({
    lessons: 3,
    organizationId,
    productId: product.id,
  });

  const lessonIds = lessons.map(({ id }) => id);

  await Promise.all([
    db
      .update(tables.lessons)
      .set({ contentStatus: "pending" })
      .where(inArray(tables.lessons.id, lessonIds)),
    db
      .insert(tables.lessonSources)
      .values(lessonIds.map((lessonId) => ({ lessonId, sourceId: source.id }))),
  ]);

  return { courseId: course.id, lessonIds };
}

const openAsks = (lessonIds: string[]) =>
  db.query.brandDraftAsks.findMany({ where: { lessonId: { in: lessonIds }, state: "reading" } });

describe(askForLessons, () => {
  it("writes a lesson once however many press at once, and holds money for each", async () => {
    const { organizationId, owner } = await payingCompany();
    await signInAs(owner);
    const input = await suggestedCourse(organizationId);

    const answers = await Promise.all([1, 2].map(() => askForLessons({ input, organizationId })));

    const counts = answers.map((answer) => ("asked" in answer ? answer.asked : 0));

    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(3);

    await expect(
      db.$count(tables.brandHolds, matching.brandHolds({ organizationId })),
    ).resolves.toBe(3);

    const [first] = await openAsks(input.lessonIds);
    await failDraftAsk({ askId: first?.id ?? "", problem: "missing", said: "send.ts" });

    const states = await readLessonStates({ lessonIds: input.lessonIds, organizationId });

    expect(states.get(first?.lessonId ?? "")).toMatchObject({
      problem: { code: "missing", said: "send.ts" },
      status: "unwritten",
    });

    expect([...states.values()].filter(({ status }) => status === "writing")).toHaveLength(2);

    // Asking again starts only the one that failed.
    await expect(askForLessons({ input, organizationId })).resolves.toMatchObject({ asked: 1 });
  });

  it("writes no other company's lessons, and none without a plan", async () => {
    const theirs = await payingCompany();
    const input = await suggestedCourse(theirs.organizationId);

    const ours = await payingCompany();
    await signInAs(ours.owner);

    await expect(
      askForLessons({ input, organizationId: ours.organizationId }),
    ).resolves.toMatchObject({ asked: 0 });

    const { organization, owner } = await brandSiteFixture();
    await signInAs(owner);

    await expect(
      askForLessons({
        input: await suggestedCourse(organization.id),
        organizationId: organization.id,
      }),
    ).resolves.toMatchObject({ asked: 0, stopped: "subscriptionNeeded" });
  });
});

describe("a course suggested from a company's documents", () => {
  it("is never written from what its team keeps to itself", async () => {
    const { organizationId, owner } = await payingCompany();
    await signInAs(owner);
    const product = await productFixture({ organizationId });

    const press = async (audience: BrandDocumentAudience) => {
      const document = foundRow(
        await db
          .insert(tables.brandDocuments)
          .values({ audience, organizationId, origin: "upload", state: "ready", title: "Guide" })
          .returning(),
      );

      return askForDraft({
        input: {
          id: randomUUID(),
          input: {
            documentIds: [document.id],
            kind: "course",
            language: "en",
            pictureIds: [],
            problemId: null,
            productId: product.id,
            section: null,
            title: "",
          },
        },
        organizationId,
      });
    };

    await expect(press("team")).resolves.toStrictEqual({ status: "invalid" });
    await expect(press("public")).resolves.toStrictEqual({ status: "asked" });
  });
});
