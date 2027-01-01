import { randomUUID } from "node:crypto";
import { db, eq, foundRow, inArray, matching, tables } from "@zoonk/db";
import { type BrandDocumentAudience } from "@zoonk/db/enums";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { pageCourseFixture } from "@zoonk/testing/fixtures/page-lessons";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { readLessonStates } from "../courses/_utils/read-lesson-states";
import { getBrandCourse } from "../courses/get-brand-course";
import { translateCourse } from "../courses/translate-course";
import { getLessonDraft } from "../lesson-drafts/get-lesson-draft";
import { findCourseWords } from "./_utils/course-words";
import { askForDraft } from "./ask-for-draft";
import { askForLessons } from "./ask-for-lessons";
import { failDraftAsk, saveDraftedLanguage } from "./draft-work";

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
    await failDraftAsk({ askId: first?.id ?? "", problem: "madeUp", said: "send.ts" });

    const states = await readLessonStates({ lessonIds: input.lessonIds, organizationId });

    expect(states.get(first?.lessonId ?? "")).toMatchObject({
      problem: { code: "madeUp", said: "send.ts" },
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

/** A paying company whose page is in two languages, with its owner signed in. */
async function companyInPortuguese() {
  const company = await payingCompany();

  await db
    .update(tables.brandSites)
    .set({ languages: ["en", "pt"] })
    .where(eq(tables.brandSites.organizationId, company.organizationId));

  await signInAs(company.owner);
  return company;
}

/** A course of four lessons in two chapters, started in Portuguese and not translated yet. */
async function courseInPortuguese() {
  const { organizationId, product } = await companyInPortuguese();

  const original = await pageCourseFixture({
    chapters: 2,
    lessons: 2,
    organizationId,
    productId: product.id,
    title: "Get paid on time",
  });

  const started = await translateCourse({
    input: { courseId: original.course.id, language: "pt", requestKey: randomUUID() },
    organizationId,
  });

  const { courseId = "" } = "courseId" in started ? started : {};

  const read = async () => {
    const answer = await getBrandCourse({ courseId, organizationId });
    return answer.status === "ready" ? answer.course : null;
  };

  const lessons = (await read())?.chapters.flatMap((chapter) => chapter.lessons) ?? [];
  return { courseId, lessonIds: lessons.map(({ id }) => id), organizationId, original, read };
}

describe("a course in another language", () => {
  it("is translated by one press, its own words beside its first lesson", async () => {
    const { courseId, lessonIds, organizationId, original, read } = await courseInPortuguese();
    const press = () => askForLessons({ input: { courseId, lessonIds }, organizationId });

    await expect(press()).resolves.toStrictEqual({ asked: 4, status: "asked", stopped: null });

    const asks = await openAsks(lessonIds);
    const inputs = asks.map(({ input }) => input);

    expect(inputs).toHaveLength(4);

    expect(inputs).toStrictEqual(
      expect.arrayContaining(
        original.lessons.map(({ id: lessonId }, index) => ({
          ...(index === 0 && { courseId }),
          kind: "language",
          language: "pt",
          lessonId,
        })),
      ),
    );

    const readWords = () => findCourseWords({ courseId, language: "pt", organizationId });
    const words = await readWords();
    const [, late] = (await read())?.chapters ?? [];

    // Its team names one chapter while the lesson is still being written.
    await db
      .update(tables.chapters)
      .set({ title: "Quem atrasa" })
      .where(eq(tables.chapters.id, late?.id ?? ""));

    const first = asks.find(({ lessonId }) => lessonId === lessonIds[0]);
    const written = await getLessonDraft({ id: original.lessons[0]?.id ?? "", organizationId });
    const draft = written.status === "ready" ? written.lesson.draft : null;

    if (!draft) {
      throw new Error("Expected the lesson in English");
    }

    await saveDraftedLanguage({
      askId: first?.id ?? "",
      drafted: {
        draft: { ...draft, language: "pt", title: "Envie a fatura" },
        said: words.map(({ text }) => `${text}, em português`),
        words,
      },
    });

    await expect(read()).resolves.toMatchObject({
      chapters: [
        {
          lessons: [{ state: { status: "draft", title: "Envie a fatura" } }, {}],
          title: `${words.at(-2)?.text}, em português`,
        },
        { title: "Quem atrasa" },
      ],
      title: "Get paid on time, em português",
    });

    // Said once, they don't go along with the lessons asked for later.
    await expect(readWords()).resolves.toStrictEqual([]);
  });
});

describe("a lesson asked for in another language", () => {
  it("never takes another company's course along", async () => {
    const theirs = await courseInPortuguese();
    const { organizationId, product } = await companyInPortuguese();
    const alone = await pageCourseFixture({ organizationId, productId: product.id });
    const id = randomUUID();

    await expect(
      askForDraft({
        input: {
          id,
          input: {
            courseId: theirs.courseId,
            kind: "language",
            language: "pt",
            lessonId: alone.lessons[0]?.id,
          },
        },
        organizationId,
      }),
    ).resolves.toStrictEqual({ status: "asked" });

    const ask = await db.query.brandDraftAsks.findFirst({ where: { id } });

    expect(ask?.input).not.toHaveProperty("courseId");

    await expect(
      findCourseWords({ courseId: theirs.courseId, language: "pt", organizationId }),
    ).resolves.toStrictEqual([]);
  });

  it("needs a plan when it's a course's, whatever free draft is left", async () => {
    const { courseId, lessonIds, organizationId } = await courseInPortuguese();

    await db
      .update(tables.subscriptions)
      .set({ endedAt: new Date(), status: "canceled" })
      .where(eq(tables.subscriptions.referenceId, organizationId));

    await expect(
      askForLessons({ input: { courseId, lessonIds }, organizationId }),
    ).resolves.toStrictEqual({ asked: 0, status: "asked", stopped: "subscriptionNeeded" });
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
