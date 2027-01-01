import { randomUUID } from "node:crypto";
import { draftLessonFromRecording } from "@zoonk/ai/tasks/brands/draft-lesson-from-recording";
import { NoStepsFoundError } from "@zoonk/ai/tasks/brands/drafted-lesson";
import { suggestCompanyLessons } from "@zoonk/ai/tasks/brands/suggest-company-lessons";
import {
  type CompanyLesson,
  writeCompanyLesson,
} from "@zoonk/ai/tasks/brands/write-company-lesson";
import { type DraftAskInput } from "@zoonk/core/brands/draft-asks/contract";
import { db, foundRow, tables } from "@zoonk/db";
import { type DraftAskKind } from "@zoonk/db/enums";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { taskResult } from "@zoonk/testing/task-result";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { startDraftAsk } from "./start-draft-ask";

const { files, pages } = vi.hoisted(() => ({
  files: new Map<string, { bytes: Uint8Array; contentType: string }>(),
  pages: new Map<string, { body: string | Uint8Array; contentType: string }>(),
}));

// copied-on-purpose: Vitest hoists a mock only in the file that asks for it.
vi.mock(
  "../../../../../../packages/core/src/library/sources/upload-blob",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    deleteUploadedBlob: vi.fn(async (url: string) => files.delete(url)),
    readUploadedBlob: vi.fn(async (url: string) => {
      const file = files.get(url);
      return file ? { ...file, url } : null;
    }),
  }),
);

vi.mock("@vercel/blob", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  put: vi.fn(
    async (pathname: string, bytes: Uint8Array, { contentType }: { contentType: string }) => {
      files.set(pathname, { bytes, contentType });
      return { url: pathname };
    },
  ),
}));

vi.mock(
  "../../../../../../packages/core/src/library/sources/fetch-document",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    fetchDocument: vi.fn(async (url: string) => {
      const page = pages.get(url);

      if (!page) {
        throw new Error(`Nothing at ${url}`);
      }

      const bytes = typeof page.body === "string" ? new TextEncoder().encode(page.body) : page.body;
      return { bytes, charset: "utf8", contentType: page.contentType, url };
    }),
  }),
);

vi.mock("@zoonk/ai/tasks/brands/draft-lesson-from-recording", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  draftLessonFromRecording: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/write-company-lesson", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  writeCompanyLesson: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/suggest-company-lessons", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  suggestCompanyLessons: vi.fn(),
}));

/** Answers as the model would, and holds the answer to what whoever asked checks. */
function answerWith(lesson: Partial<CompanyLesson>) {
  vi.mocked(writeCompanyLesson).mockImplementation(async ({ assertUsable }) => {
    const answer = {
      button: "Send one",
      leftOut: [],
      needs: "",
      screens: [],
      title: "Send an invoice",
      ...lesson,
    };

    assertUsable?.(answer);
    return taskResult(answer);
  });
}

const codeScreen = (shows: { code: number; lines?: string }[], line = "Run it.") => ({
  fixes: [],
  line,
  link: null,
  name: "Run it",
  shows: shows.map(({ code, lines = "" }) => ({
    code,
    file: "",
    isPart: false,
    lines,
    marked: "",
  })),
  type: "code" as const,
  why: "",
});

const WORDS = "Marlowick sends an invoice by its address, and says when someone opened it. ".repeat(
  2,
);

const FIRST_FILE = 'const marlowick = connect();\nmarlowick.draft("INV-1");';
const LAST_FILE = `${FIRST_FILE}\nmarlowick.send("INV-1");`;

const FIRST_PAGE = `# Draft\n${WORDS}\n\`\`\`ts title="send.ts"\n${FIRST_FILE}\n\`\`\``;

const LAST_PAGE = `# Send\n${WORDS}\n\`\`\`ts title="send.ts"\n${LAST_FILE}\n\`\`\`

\`\`\`bash
npx tsx send.ts
\`\`\`

\`\`\`text
Sent INV-1
\`\`\``;

const PLACE = { language: "en", problemId: null, productId: null, title: "" };

async function ask(kind: DraftAskKind, toInput: (organizationId: string) => DraftAskInput) {
  const { organization, owner } = await brandSiteFixture();
  const input = toInput(organization.id);

  const { id } = foundRow(
    await db
      .insert(tables.brandDraftAsks)
      .values({
        askedById: owner.id,
        framesUrl: input.kind === "recording" ? input.frames : null,
        id: randomUUID(),
        input,
        isFree: true,
        kind,
        organizationId: organization.id,
      })
      .returning(),
  );

  return { id, organizationId: organization.id };
}

async function askRecording() {
  const frame = await sharp({
    create: { background: "#446", channels: 3, height: 480, width: 854 },
  })
    .jpeg()
    .toBuffer();

  const recording = {
    frames: [0, 1, 2, 3, 4].map((second) => ({ jpeg: frame.toString("base64"), second })),
    seconds: 5,
  };

  const asked = await ask("recording", (organizationId) => {
    const frames = `sources/${organizationId}/${randomUUID()}.json`;

    files.set(frames, {
      bytes: new TextEncoder().encode(JSON.stringify(recording)),
      contentType: "application/json",
    });

    return { ...PLACE, frames, kind: "recording" };
  });

  const { framesUrl } = await read(asked.id);
  return { ...asked, frames: framesUrl ?? "" };
}

const read = (id: string) =>
  db.query.brandDraftAsks.findFirst({ where: { id } }).then((row) => foundRow(row));

async function run(id: string) {
  await getRun(await startDraftAsk(id)).returnValue;
  return read(id);
}

describe("a lesson our AI drafts for a company", () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
  });

  it("keeps a recording's steps for the device that has it, and deletes its pictures", async () => {
    const { frames, id } = await askRecording();
    const screen = { clip: null, line: "Open **Drafts**.", press: null, shows: "A menu", still: 4 };

    vi.mocked(draftLessonFromRecording).mockResolvedValue(
      taskResult({ area: null, button: "Send it", screens: [screen], title: "Send an invoice" }),
    );

    await expect(run(id)).resolves.toMatchObject({
      framesUrl: null,
      state: "cutting",
      steps: { screens: [screen], seconds: 5 },
    });

    expect(files.has(frames)).toBeFalsy();
  });

  it("deletes the pictures of a recording that shows nothing, and says so", async () => {
    const { frames, id } = await askRecording();
    vi.mocked(draftLessonFromRecording).mockRejectedValue(new NoStepsFoundError("Nothing"));

    await expect(run(id)).resolves.toMatchObject({
      framesUrl: null,
      problem: "noSteps",
      state: "failed",
    });

    expect(files.has(frames)).toBeFalsy();
  });

  it("makes a draft from a page's own words, pictures and code", async () => {
    const site = `https://help-${randomUUID()}.example.com`;

    const picture = await sharp({
      create: { background: "#446", channels: 3, height: 400, width: 600 },
    })
      .png()
      .toBuffer();

    pages.set(`${site}/share`, {
      body: `<main><h1>Share</h1><p>${WORDS}</p><img src="/gone.png"><p>Open the menu.</p><img alt="Menu" src="/menu.png"><pre data-language="bash">npx tsx send.ts</pre></main>`,
      contentType: "text/html",
    });

    pages.set(`${site}/menu.png`, { body: picture, contentType: "image/png" });

    const { id, organizationId } = await ask("material", () => ({
      ...PLACE,
      documentIds: [],
      kind: "material",
      links: [`${site}/share`],
      pictureIds: [],
    }));

    const press = { height: 0.1, width: 0.2, x: 0.1, y: 0.1 };

    const shown = {
      link: null,
      name: "Share it",
      part: null,
      picture: 1,
      press,
      shows: "The menu",
      type: "picture" as const,
    };

    answerWith({
      screens: [
        { ...shown, line: "A folder anyone can open." },
        { ...shown, line: "Press **Share**." },
        codeScreen([{ code: 1 }]),
      ],
      title: "Share a folder",
    });

    await expect(run(id)).resolves.toMatchObject({ state: "ready" });

    expect(writeCompanyLesson).toHaveBeenCalledWith(
      expect.objectContaining({
        material: expect.stringContaining("Open the menu.\n\n[picture 1] Menu"),
        pictures: [expect.objectContaining({ mediaType: "image/webp" })],
      }),
    );

    const [attachment] = await db.query.brandAttachments.findMany({ where: { organizationId } });

    await expect(db.query.brandLessonDrafts.findFirst({ where: { id } })).resolves.toMatchObject({
      draft: {
        screens: [
          { pictureId: attachment?.id, ring: null, text: "A folder anyone can open." },
          { pictureId: attachment?.id, ring: press, text: "Press **Share**." },
          { blocks: [{ commands: "npx tsx send.ts", output: "" }] },
        ],
        title: "Share a folder",
      },
      lessonId: null,
      organizationId,
    });
  });

  it("suggests a course nobody can open yet, and writes its lesson from the page's own bytes", async () => {
    const { organization, owner, product } = await brandSiteFixture();
    const organizationId = organization.id;
    const site = `https://docs-${randomUUID()}.example.com`;

    const { id: documentId } = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({ organizationId, origin: "site", state: "ready", title: "Docs", url: site })
        .returning(),
    );

    const texts = Object.entries({ draft: FIRST_PAGE, send: LAST_PAGE });

    const stored = await db
      .insert(tables.sources)
      .values(
        texts.map(([path, extractedText]) => ({
          contentHash: randomUUID(),
          extractedText,
          fetchedAt: new Date(),
          identityKey: randomUUID(),
          kind: "official" as const,
          language: "en",
          organizationId,
          title: path,
          url: `${site}/${path}`,
        })),
      )
      .returning({ id: tables.sources.id });

    await db
      .insert(tables.brandDocumentSources)
      .values(stored.map(({ id: sourceId }) => ({ documentId, sourceId })));

    const suggestion = { from: "", to: "" };

    vi.mocked(suggestCompanyLessons).mockResolvedValue(
      taskResult({
        chapters: [
          {
            lessons: [
              { ...suggestion, page: 1, title: "Draft an invoice" },
              { ...suggestion, page: 2, title: "Send an invoice" },
            ],
            title: "Send invoices",
          },
        ],
        icon: "receipt",
        leftOut: [],
        line: "An invoice sent from your own code",
        needs: "You need Node.js and a test key",
        pictures: [],
        title: "Invoices by code",
      }),
    );

    const start = async (input: DraftAskInput, lessonId: string | null = null) => {
      const { id } = foundRow(
        await db
          .insert(tables.brandDraftAsks)
          .values({
            askedById: owner.id,
            id: randomUUID(),
            input,
            kind: input.kind,
            lessonId,
            organizationId,
          })
          .returning(),
      );

      return run(id);
    };

    const course = await start({
      ...PLACE,
      documentIds: [documentId],
      kind: "course",
      pictureIds: [],
      productId: product.id,
      section: null,
    });

    expect(course.state).toBe("ready");

    const made = foundRow(
      await db.query.academyCourses.findFirst({
        where: { courseId: course.id },
        with: {
          course: {
            with: {
              courseChapters: {
                with: {
                  chapter: {
                    with: { lessons: { orderBy: { position: "asc" }, with: { lesson: true } } },
                  },
                },
              },
            },
          },
        },
      }),
    );

    const lessons = made.course.courseChapters.flatMap(({ chapter }) =>
      chapter.lessons.map(({ lesson }) => lesson),
    );

    expect(made).toMatchObject({
      icon: "receipt",
      needs: "You need Node.js and a test key",
      position: null,
    });

    expect(lessons.map(({ contentStatus, title }) => [title, contentStatus])).toStrictEqual([
      ["Draft an invoice", "pending"],
      ["Send an invoice", "pending"],
    ]);

    const lessonId = lessons[1]?.id ?? "";

    // Nothing of the company's has that key, so the lesson isn't kept.
    answerWith({ screens: [codeScreen([{ code: 1 }], "Set `SEND_KEY` first.")] });

    await expect(start({ kind: "lesson", lessonId }, lessonId)).resolves.toMatchObject({
      problem: "madeUp",
      report: { said: "SEND_KEY" },
      state: "failed",
    });

    answerWith({
      screens: [
        codeScreen([{ code: 3 }], "An invoice, sent."),
        codeScreen([{ code: 1 }, { code: 2 }]),
      ],
    });

    await expect(start({ kind: "lesson", lessonId }, lessonId)).resolves.toMatchObject({
      state: "ready",
    });

    await expect(
      db.query.brandLessonDrafts.findFirst({ where: { lessonId } }),
    ).resolves.toMatchObject({
      draft: {
        action: { label: "", url: "" },
        productId: product.id,
        screens: [
          { blocks: [{ commands: "", output: "Sent INV-1" }] },
          {
            blocks: [
              { code: LAST_FILE, marked: [{ from: 3, to: 3 }], name: "send.ts" },
              { commands: "npx tsx send.ts" },
            ],
          },
        ],
        title: "Send an invoice",
      },
    });
  });
});
