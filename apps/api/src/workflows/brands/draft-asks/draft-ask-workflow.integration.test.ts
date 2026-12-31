import { randomUUID } from "node:crypto";
import { draftLessonFromPage } from "@zoonk/ai/tasks/brands/draft-lesson-from-page";
import { draftLessonFromRecording } from "@zoonk/ai/tasks/brands/draft-lesson-from-recording";
import { NoStepsFoundError } from "@zoonk/ai/tasks/brands/drafted-lesson";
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

vi.mock("@zoonk/ai/tasks/brands/draft-lesson-from-page", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  draftLessonFromPage: vi.fn(),
}));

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
      draftId: null,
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

  it("makes a draft of a help page's own pictures", async () => {
    const site = `https://help-${randomUUID()}.example.com`;

    const picture = await sharp({
      create: { background: "#446", channels: 3, height: 400, width: 600 },
    })
      .png()
      .toBuffer();

    pages.set(`${site}/share`, {
      body: '<main><h1>Share</h1><p>Open the menu.</p><img src="/gone.png"><p>Then share.</p><img src="/menu.png"></main>',
      contentType: "text/html",
    });

    pages.set(`${site}/menu.png`, { body: picture, contentType: "image/png" });

    const { id, organizationId } = await ask("page", () => ({
      ...PLACE,
      kind: "page",
      url: `${site}/share`,
    }));

    const press = { height: 0.1, width: 0.2, x: 0.1, y: 0.1 };

    vi.mocked(draftLessonFromPage).mockResolvedValue(
      taskResult({
        button: "Share it",
        screens: [
          { line: "A folder anyone can open.", picture: 0, press, shows: "A shared folder" },
          { line: "Press **Share**.", picture: 0, press, shows: "The menu" },
        ],
        title: "Share a folder",
      }),
    );

    const { draftId, state } = await run(id);

    expect(state).toBe("ready");

    expect(draftLessonFromPage).toHaveBeenCalledWith(
      expect.objectContaining({
        page: "Share\nOpen the menu.\nThen share.\n[picture 1]",
        pictures: [expect.objectContaining({ mediaType: "image/webp" })],
      }),
    );

    const [attachment] = await db.query.brandAttachments.findMany({ where: { organizationId } });

    await expect(
      db.query.brandLessonDrafts.findFirst({ where: { id: draftId ?? "" } }),
    ).resolves.toMatchObject({
      draft: {
        screens: [
          { pictureId: attachment?.id, ring: null, text: "A folder anyone can open." },
          { pictureId: attachment?.id, ring: press, text: "Press **Share**." },
        ],
        title: "Share a folder",
      },
      lessonId: null,
      organizationId,
    });
  });
});
