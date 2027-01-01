import { db, eq, tables } from "@zoonk/db";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { keepPrivateBlobsInMemory } from "../../_test-utils/blob-uploads";
import { signInAs } from "../../_test-utils/brand-member";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { keep, press, readLesson } from "./_test-utils/lesson-draft";
import { addLessonPicture } from "./add-lesson-picture";

vi.mock("@vercel/blob");

function photo(edge: number): Promise<Buffer> {
  return sharp({ create: { background: "#446", channels: 3, height: edge, width: edge } })
    .jpeg()
    .toBuffer();
}

/** What the browser put in our storage, which the server then reads. */
function store(files: Record<string, Uint8Array>): void {
  keepPrivateBlobsInMemory(
    Object.fromEntries(
      Object.entries(files).map(([pathname, bytes]) => [
        pathname,
        { bytes, contentType: "image/jpeg" },
      ]),
    ),
  );
}

function newPath(organizationId: string): string {
  return getSourceUploadPathname({ fileName: "shop.jpg", userId: organizationId });
}

function send({ lessonId, organizationId }: CompanyWorld, bytes: Uint8Array) {
  const pathname = newPath(organizationId);
  store({ [pathname]: bytes });
  return addLessonPicture({ input: { lessonId, pathname }, organizationId });
}

describe(addLessonPicture, () => {
  it("puts someone's own picture on a screen for learners, and takes it off again", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const added = await send(world, await photo(900));

    if (added.status !== "added") {
      throw new Error(`Expected a picture, got ${added.status}`);
    }

    const lesson = await readLesson(world);
    const [, screen] = lesson.screens;

    if (!screen) {
      throw new Error("Expected a screen");
    }

    const image = { alt: "Our shop", prompt: "Our shop" };

    const publish = (pictureId: string | null, now: typeof lesson) =>
      press({
        lesson: now,
        list: now.screens.map((row, index) => {
          if (index !== 1) {
            return keep(row);
          }

          const { image: _image, ...content } = row.content;

          return {
            edit: {
              content: pictureId ? { ...content, image } : content,
              pictureId,
              was: { content: row.content, pictureId: row.picture?.id ?? null },
            },
            id: row.key,
          };
        }),
        organizationId: world.organizationId,
      });

    await expect(publish(added.picture.id, lesson)).resolves.toMatchObject({ status: "published" });

    const shown = await readLesson(world);

    expect(shown.screens[1]).toMatchObject({
      content: screen.content,
      picture: { alt: "Our shop", id: added.picture.id },
    });

    await expect(publish(null, shown)).resolves.toMatchObject({ status: "published" });

    const { screens } = await readLesson(world);

    expect(screens[1]).toMatchObject({ picture: null });
    expect(screens[1]?.content).not.toHaveProperty("image");
  });

  it("keeps a team lesson's picture to the team", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);

    await db
      .update(tables.lessons)
      .set({ visibility: "private" })
      .where(eq(tables.lessons.id, world.lessonId));

    const added = await send(world, await photo(900));

    await expect(
      db.query.mediaAssets.findFirst({
        where: { id: { ne: world.realPicture.id }, organizationId: world.organizationId },
      }),
    ).resolves.toMatchObject({
      url: expect.stringContaining(`images/${world.organizationId}/`),
      visibility: "private",
    });

    expect(added).toMatchObject({ status: "added" });
  });

  it("takes only a picture this company was given a place for, and one that stays sharp", async () => {
    const [world, theirs] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const { organizationId } = world;

    const script = new TextEncoder().encode("<svg onload=alert(1)>");

    await expect(send(world, await photo(60))).resolves.toStrictEqual({ status: "tooSmall" });
    await expect(send(world, script)).resolves.toStrictEqual({ status: "unreadable" });

    // A file of theirs, a lesson of theirs, and a document of ours that must stay.
    const pathname = newPath(theirs.organizationId);
    const own = newPath(organizationId);
    const bytes = await photo(900);
    store({ [own]: bytes, [pathname]: bytes });

    await db
      .insert(tables.brandDocuments)
      .values({ organizationId, origin: "upload", state: "ready", title: "Plan", url: own });

    const { lessonId } = world;

    const answers = await Promise.all([
      addLessonPicture({ input: { lessonId, pathname }, organizationId }),
      addLessonPicture({ input: { lessonId: theirs.lessonId, pathname: own }, organizationId }),
      addLessonPicture({ input: { lessonId, pathname: own }, organizationId }),
      addLessonPicture({ input: { lessonId, pathname }, organizationId: theirs.organizationId }),
    ]);

    expect(answers.map((answer) => answer.status)).toStrictEqual([
      "invalid",
      "notFound",
      "invalid",
      "notFound",
    ]);

    await expect(
      db.query.mediaAssets.findMany({ where: { organizationId } }),
    ).resolves.toStrictEqual([world.realPicture]);
  });
});
