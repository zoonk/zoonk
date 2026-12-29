import { randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { db } from "@zoonk/db";
import { personFixture, projectFixture } from "@zoonk/testing/fixtures/people";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { PUBLIC_IMAGE_HOSTS } from "@zoonk/utils/public-image-hosts";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { storedAt, toGetResult } from "../../_test-utils/blob-uploads";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { deliverPageRemovals } from "../../_test-utils/page-removals";
import { removePageRow } from "../profile/remove";
import { getPublicPerson } from "../public/get-public-person";
import { type PictureTarget, removePagePicture, savePagePicture } from "./save-picture";

const PRIVATE_STORE = "https://store.private.blob.vercel-storage.com";
const PHOTO = { kind: "photo" } satisfies PictureTarget;

/** The public store as these writes left it. */
const publicFiles = new Map<string, Buffer>();
const uploads = new Map<string, { bytes: Uint8Array; contentType: string }>();

/** A phone's picture: on its side, with where it was taken. */
async function phonePicture() {
  return sharp({ create: { background: "#aa7755", channels: 3, height: 300, width: 500 } })
    .jpeg()
    .withExif({ IFD0: { Copyright: "Ana Souza" }, IFD3: { GPSLatitudeRef: "S" } })
    .withMetadata({ orientation: 6 })
    .toBuffer();
}

function upload({
  bytes,
  contentType = "image/jpeg",
  userId,
}: {
  bytes: Uint8Array;
  contentType?: string;
  userId: string;
}): string {
  const pathname = getSourceUploadPathname({ fileName: "photo.jpg", userId });
  uploads.set(pathname, { bytes, contentType });
  return pathname;
}

async function sendPicture(userId: string) {
  return upload({ bytes: await phonePicture(), userId });
}

function readImage(userId: string) {
  return db.query.users
    .findFirst({ columns: { image: true }, where: { id: userId } })
    .then((user) => user?.image ?? null);
}

/** Reads the next upload as it is now, and answers once it's released. */
function holdNextRead() {
  const [read, held] = [Promise.withResolvers<null>(), Promise.withResolvers<null>()];

  vi.mocked(get).mockImplementationOnce(async (pathname) => {
    const file = uploads.get(pathname);
    read.resolve(null);
    await held.promise;
    return file ? toGetResult({ ...file, pathname, url: `${PRIVATE_STORE}/${pathname}` }) : null;
  });

  return { read: read.promise, release: () => held.resolve(null) };
}

describe(savePagePicture, () => {
  beforeEach(() => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    publicFiles.clear();
    uploads.clear();
    vi.mocked(checkPagePicture).mockClear();

    vi.mocked(put).mockImplementation(async (pathname, body, options) => {
      const name = options.allowOverwrite
        ? pathname
        : pathname.replace(/\.webp$/u, `-${randomUUID()}.webp`);

      const url = `https://${PUBLIC_IMAGE_HOSTS[0]}/${name}`;
      publicFiles.set(url, Buffer.from(body as Buffer));
      return storedAt({ pathname, url });
    });

    vi.mocked(get).mockImplementation(async (pathname) => {
      const file = uploads.get(pathname);
      return file ? toGetResult({ ...file, pathname, url: `${PRIVATE_STORE}/${pathname}` }) : null;
    });

    vi.mocked(del).mockImplementation(async (target) => {
      for (const url of [target].flat()) {
        publicFiles.delete(url);
        uploads.delete(url.replace(`${PRIVATE_STORE}/`, ""));
      }
    });
  });

  it("keeps an upright square of the photo without its camera's data, and nothing else", async () => {
    const person = await personFixture({ profile: { publishedAt: null } });
    mockSession(person.id);
    const pathname = await sendPicture(person.id);

    const result = await savePagePicture({ pathname, target: PHOTO });

    expect(result).toMatchObject({ change: { page: { photoState: "shown" } }, status: "saved" });

    const url = await readImage(person.id);
    const [stored] = [...publicFiles.values()];
    const { exif, hasAlpha, height, orientation, width } = await sharp(stored).metadata();

    expect(url).toContain(getPagePictureFolder(person.id));
    expect(url).not.toContain(person.id);

    expect({ exif, hasAlpha, orientation }).toStrictEqual({
      exif: undefined,
      hasAlpha: false,
      orientation: undefined,
    });

    expect(width).toBe(height);
    expect(uploads.size).toBe(0);
  });

  it("answers the same upload sent twice once, and deletes the photo it replaces", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const first = await sendPicture(person.id);
    await savePagePicture({ pathname: first, target: PHOTO });

    await expect(savePagePicture({ pathname: first, target: PHOTO })).resolves.toMatchObject({
      change: { changed: false },
      status: "saved",
    });

    await savePagePicture({ pathname: await sendPicture(person.id), target: PHOTO });
    await deliverPageRemovals(person.id);

    expect([...publicFiles.keys()]).toStrictEqual([await readImage(person.id)]);
  });

  it("stores nothing of a picture that can't be public, or that isn't one", async () => {
    const person = await personFixture();
    mockSession(person.id);

    vi.mocked(checkPagePicture).mockResolvedValueOnce({
      latencyMs: 0,
      model: "",
      probability: 1,
      refused: true,
      requestedModel: "",
      state: "",
      systemPrompt: "",
      usage: { inputTokens: 0, outputTokens: 0 },
    });

    await expect(
      savePagePicture({ pathname: await sendPicture(person.id), target: PHOTO }),
    ).resolves.toStrictEqual({ status: "pictureRefused" });

    const text = upload({ bytes: new TextEncoder().encode("<script>"), userId: person.id });

    await expect(savePagePicture({ pathname: text, target: PHOTO })).resolves.toStrictEqual({
      status: "unreadable",
    });

    await expect(readImage(person.id)).resolves.toBeNull();
    expect([publicFiles.size, uploads.size]).toStrictEqual([0, 0]);
  });

  it("never touches somebody else's project, or reads somebody else's upload", async () => {
    const [owner, other] = await Promise.all([personFixture(), personFixture()]);
    const project = await projectFixture({ userId: owner.id });
    const theirs = await sendPicture(owner.id);
    mockSession(other.id);

    await expect(savePagePicture({ pathname: theirs, target: PHOTO })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      savePagePicture({
        pathname: await sendPicture(other.id),
        target: { id: project.id, kind: "project" },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(removePagePicture({ id: project.id, kind: "project" })).resolves.toStrictEqual({
      status: "notFound",
    });

    expect(publicFiles.size).toBe(0);

    const guest = await userFixture();
    mockGuestSession(guest.id);

    await expect(
      savePagePicture({ pathname: await sendPicture(guest.id), target: PHOTO }),
    ).resolves.toStrictEqual({ status: "accountNeeded" });
  });

  it("leaves a photo its owner hid from a public page hidden", async () => {
    const person = await personFixture({ profile: { showsPhoto: false } });
    mockSession(person.id);
    await savePagePicture({ pathname: await sendPicture(person.id), target: PHOTO });

    await expect(readImage(person.id)).resolves.not.toBeNull();
    await expect(getPublicPerson(person.username)).resolves.toMatchObject({ photoUrl: null });
  });

  it("deletes a project's picture with the project", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const { id } = await projectFixture({ userId: person.id });
    const pathname = await sendPicture(person.id);
    await savePagePicture({ pathname, target: { id, kind: "project" } });

    expect(publicFiles.size).toBe(1);

    await removePageRow({ id, section: "projects" });
    await deliverPageRemovals(person.id);

    expect(publicFiles.size).toBe(0);
  });

  it("deletes a picture its owner takes off", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const project = await projectFixture({ userId: person.id });
    const target = { id: project.id, kind: "project" } satisfies PictureTarget;
    await savePagePicture({ pathname: await sendPicture(person.id), target });

    expect(publicFiles.size).toBe(1);

    await expect(removePagePicture(target)).resolves.toMatchObject({ status: "saved" });

    await deliverPageRemovals(person.id);

    expect(publicFiles.size).toBe(0);

    await expect(getPublicPerson(person.username)).resolves.toMatchObject({
      projects: [{ imageUrl: null }],
    });
  });

  it("checks and charges once for the same upload sent twice together", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const request = { pathname: await sendPicture(person.id), target: PHOTO };
    const answers = await Promise.all([savePagePicture(request), savePagePicture(request)]);

    expect(answers.map(({ status }) => status)).toStrictEqual(["saved", "saved"]);
    expect(checkPagePicture).toHaveBeenCalledOnce();

    // The one that stored its copy second has it deleted.
    await deliverPageRemovals(person.id);

    expect([...publicFiles.keys()]).toStrictEqual([await readImage(person.id)]);

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "assist", userId: person.id } }),
    ).resolves.toHaveLength(1);
  });

  it("doesn't check again when the same upload was put there while this request read it", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const request = { pathname: await sendPicture(person.id), target: PHOTO };
    const { read, release } = holdNextRead();

    const late = savePagePicture(request);
    await read;
    await savePagePicture(request);
    release();

    await expect(late).resolves.toMatchObject({ status: "saved" });
    expect(checkPagePicture).toHaveBeenCalledOnce();
  });

  it("keeps the photo chosen last when an earlier one was slow to read", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const [slow, chosen] = [await sendPicture(person.id), await sendPicture(person.id)];
    const { read, release } = holdNextRead();

    const late = savePagePicture({ pathname: slow, target: PHOTO });
    await read;
    await savePagePicture({ pathname: chosen, target: PHOTO });
    const url = await readImage(person.id);
    release();

    await expect(late).resolves.toMatchObject({ change: { changed: false }, status: "saved" });
    await expect(readImage(person.id)).resolves.toBe(url);
    expect([...publicFiles.keys()]).toStrictEqual([url]);
    expect(checkPagePicture).toHaveBeenCalledOnce();
  });

  it("checks and charges once for a photo the store failed to keep", async () => {
    const person = await personFixture();
    mockSession(person.id);
    const request = { pathname: await sendPicture(person.id), target: PHOTO };
    vi.mocked(put).mockRejectedValueOnce(new Error("store unavailable"));

    await expect(savePagePicture(request)).rejects.toThrow("store unavailable");
    await expect(savePagePicture(request)).resolves.toMatchObject({ status: "saved" });
    expect(checkPagePicture).toHaveBeenCalledOnce();

    await expect(
      db.query.usageRecords.findMany({ where: { kind: "assist", userId: person.id } }),
    ).resolves.toHaveLength(1);
  });

  it("keeps the photo off when its owner takes it off while a new one is checked", async () => {
    const person = await personFixture();
    mockSession(person.id);
    await savePagePicture({ pathname: await sendPicture(person.id), target: PHOTO });

    const answer = await checkPagePicture({
      image: { data: new Uint8Array(), mediaType: "image/png" },
    });

    vi.mocked(checkPagePicture).mockImplementationOnce(async () => {
      await removePagePicture(PHOTO);
      return answer;
    });

    await expect(
      savePagePicture({ pathname: await sendPicture(person.id), target: PHOTO }),
    ).resolves.toMatchObject({ change: { page: { photoUrl: null } }, status: "saved" });

    await deliverPageRemovals(person.id);

    await expect(readImage(person.id)).resolves.toBeNull();
    expect([publicFiles.size, uploads.size]).toStrictEqual([0, 0]);
  });
});
