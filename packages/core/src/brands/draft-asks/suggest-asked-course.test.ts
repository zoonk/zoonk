import { randomUUID } from "node:crypto";
import {
  type SuggestedCourse,
  suggestCompanyLessons,
} from "@zoonk/ai/tasks/brands/suggest-company-lessons";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { payingCompany } from "../../_test-utils/company-learner";
import { attachShots } from "../attachments/_test-utils/attachment-files";
import { listLessons, readCourse } from "../courses/_test-utils/read-course";
import { addCoursePart } from "../courses/add-course-part";
import { getLessonDraft } from "../lesson-drafts/get-lesson-draft";
import { askForDraft } from "./ask-for-draft";
import { askForLessons } from "./ask-for-lessons";
import { readLessonMaterial } from "./read-asked-material";
import { saveAskedCourse, suggestAskedCourse } from "./suggest-asked-course";
import { saveAskedLesson } from "./write-asked-lesson";

vi.mock("@vercel/blob");
vi.mock("../../follow-ups/follow-up-starter", { spy: true });

vi.mock("@zoonk/ai/tasks/brands/suggest-company-lessons", () => ({
  suggestCompanyLessons: vi.fn(),
}));

const SITE = "https://docs.marlowick.example";

type Owner = { organizationId: string };

/** Pages are read one after another, in the order the site lists them. */
const readAt = (index: number) => new Date(Date.now() + index);

/** A document that's read already: a site's pages by their path, or a file with none. */
async function documentOf(
  { organizationId }: Owner,
  { pages, url }: { pages: Record<string, string>; url: string | null },
): Promise<string> {
  const document = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({
        audience: "public",
        organizationId,
        origin: url ? "site" : "upload",
        state: "ready",
        title: url ?? "Guide",
        url,
      })
      .returning(),
  );

  const sources = await db
    .insert(tables.sources)
    .values(
      Object.entries(pages).map(([path, extractedText], index) => ({
        contentHash: randomUUID(),
        createdAt: readAt(index),
        extractedText,
        fetchedAt: readAt(index),
        identityKey: randomUUID(),
        kind: "official" as const,
        language: "en",
        organizationId,
        title: path,
        url: url && `${SITE}/${path}`,
      })),
    )
    .returning({ id: tables.sources.id });

  await db
    .insert(tables.brandDocumentSources)
    .values(
      sources.map(({ id }, index) => ({
        createdAt: readAt(index),
        documentId: document.id,
        sourceId: id,
      })),
    );

  return document.id;
}

const lessonOn = (page: number, title: string) => ({ from: "", page, title, to: "" });

const ANSWER: SuggestedCourse = {
  chapters: [{ lessons: [lessonOn(3, "Send it"), lessonOn(4, "Print it")], title: "Invoices" }],
  icon: "receipt",
  leftOut: [
    { page: 1, why: "It says what's to come" },
    { page: 2, why: "Only a list of links" },
  ],
  line: "An invoice, sent and printed",
  needs: "",
  pictures: [{ page: 3, picture: 2 }],
  title: "Invoices",
};

/** An academy of two courses, docs beside it, a file and two screenshots, with one course picked. */
async function suggested() {
  const { organizationId, owner, product } = await payingCompany();
  await signInAs(owner);

  const documentIds = [
    await documentOf(
      { organizationId },
      {
        pages: {
          "learn/invoices": "What a beginner needs: an account.",
          "learn/invoices/links": "Where to read more.",
          "learn/invoices/send": "Press **Send**, then run:\n\n```bash\nnpm install\n```",
          "learn/taxes": "All about taxes.",
          "learn/taxes/file": "File them.",
          "learn/taxes/plan": "Plan them.",
        },
        url: `${SITE}/learn`,
      },
    ),
    await documentOf(
      { organizationId },
      {
        pages: { "docs/api/keys": "Make a key.", "docs/api/limits": "Ten a day." },
        url: `${SITE}/docs`,
      },
    ),
    await documentOf({ organizationId }, { pages: { Print: "Press **Print**." }, url: null }),
  ];

  const pictureIds = await attachShots(organizationId, 2);
  const askId = randomUUID();

  const asked = await askForDraft({
    input: {
      id: askId,
      input: {
        documentIds,
        kind: "course",
        language: "en",
        pictureIds,
        problemId: null,
        productId: product.id,
        section: `${SITE}/learn/invoices`,
        title: "",
      },
    },
    organizationId,
  });

  expect(asked).toStrictEqual({ status: "asked" });

  vi.mocked(suggestCompanyLessons).mockImplementation(async ({ assertUsable, pages }) => {
    assertUsable?.(ANSWER);

    return {
      data: ANSWER,
      provenance: {} as never,
      systemPrompt: pages,
      usage: {} as never,
      userPrompt: "",
    };
  });

  const answer = await suggestAskedCourse({ askId, holdId: null });

  if (answer.status !== "suggested") {
    throw new Error(`Expected a course, got ${answer.problem}`);
  }

  await saveAskedCourse({ askId, outline: answer.outline });
  return { courseId: askId, organizationId, pictureIds };
}

describe("a course suggested from what a company has", () => {
  it("is the one they picked with the files beside it, and names the pages it leaves out", async () => {
    const { pictureIds, ...place } = await suggested();
    const [call] = vi.mocked(suggestCompanyLessons).mock.lastCall ?? [];

    expect(call?.pages.match(/^\[page .+$/gmu)).toStrictEqual([
      "[page 1] learn/invoices",
      "[page 2] learn/invoices/links",
      "[page 3] learn/invoices/send",
      "[page 4] Print",
      "[page 5, beside] docs/api/keys",
      "[page 6, beside] docs/api/limits",
    ]);

    expect(call?.index).toContain("an account");
    expect(call?.pictures).toHaveLength(pictureIds.length);

    const course = await readCourse(place);
    const [chapter] = course.chapters;
    const [page, ...docs] = course.leftOut;

    expect(listLessons(course).map(({ title }) => title)).toStrictEqual(["Send it", "Print it"]);

    // Not the page that introduces it, which is the course's own page here.
    expect(page).toMatchObject({ title: "learn/invoices/links", why: "Only a list of links" });
    expect(docs.map(({ title }) => title)).toStrictEqual(["docs/api/keys", "docs/api/limits"]);

    const added = await addCoursePart({
      input: {
        part: { chapterId: chapter?.id, kind: "lesson", pageId: page?.id, title: "Read more" },
        requestKey: randomUUID(),
      },
      organizationId: place.organizationId,
    });

    expect(added).toMatchObject({ status: "published" });

    const now = await readCourse(place);

    expect(now.leftOut).toStrictEqual(docs);
    expect(listLessons(now).at(-1)).toMatchObject({ hasMaterial: true, title: "Read more" });
  });

  it("gives each lesson the screenshots that go with its page, and keeps the name its team gives it meanwhile", async () => {
    const { courseId, organizationId, pictureIds } = await suggested();
    const lessons = listLessons(await readCourse({ courseId, organizationId }));
    const lessonIds = lessons.map(({ id }) => id);
    await askForLessons({ input: { courseId, lessonIds }, organizationId });

    const asks = await db.query.brandDraftAsks.findMany({
      where: { lessonId: { in: lessonIds }, organizationId },
    });

    const askOf = (title: string) => {
      const lesson = lessons.find((one) => one.title === title);
      return foundRow(asks.find(({ lessonId }) => lessonId === lesson?.id));
    };

    const [send, print] = [askOf("Send it"), askOf("Print it")];

    const material = await readLessonMaterial(send.id);

    // It has a command too, and that's no reason to leave its screen out.
    expect(material).toMatchObject({ pictureIds: [pictureIds[1]], status: "read" });
    await expect(readLessonMaterial(print.id)).resolves.toMatchObject({ pictureIds: [] });

    await db
      .update(tables.lessons)
      .set({ title: "Send your first invoice" })
      .where(eq(tables.lessons.id, send.lessonId ?? ""));

    await saveAskedLesson({
      askId: send.id,
      written: {
        draft: {
          action: { label: "", url: "" },
          cover: null,
          kind: "howTo",
          language: "en",
          problemId: null,
          productId: null,
          screens: [],
          title: "Send it",
        },
        leftOut: [],
        status: "written",
      },
    });

    await expect(
      getLessonDraft({ id: send.lessonId ?? "", organizationId }),
    ).resolves.toMatchObject({ lesson: { draft: { title: "Send your first invoice" } } });
  });
});
