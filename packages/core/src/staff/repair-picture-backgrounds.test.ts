import { del, put } from "@vercel/blob";
import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { getPrivateImageFolder } from "@zoonk/utils/user-blobs";
import { headers } from "next/headers";
import sharp, { type Stats } from "sharp";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { keepPrivateBlobsInMemory, storeBlobUploads, storedAt } from "../_test-utils/blob-uploads";
import { repairPictureBackgrounds } from "./repair-picture-backgrounds";

/** A drawing on transparent pixels, as image models return a cutout. */
function cutout(): Promise<Buffer> {
  return sharp({ create: { background: "#00000000", channels: 4, height: 8, width: 8 } })
    .composite([
      {
        input: { create: { background: "#1e3a8a", channels: 4, height: 4, width: 4 } },
        left: 2,
        top: 2,
      },
    ])
    .webp()
    .toBuffer();
}

function onWhite(): Promise<Buffer> {
  return sharp({ create: { background: "#ffffff", channels: 3, height: 8, width: 8 } })
    .webp()
    .toBuffer();
}

async function signInStaff(scopes: string[]) {
  const admin = await userFixture({ role: "admin" });

  const { accessToken } = await cliTokenFixture({
    scopes: [...scopes, "offline_access"],
    user: admin,
  });

  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

/** Serves each picture's file; `null` is one that's gone. Other tests' pictures are opaque. */
async function serveStored(files: Record<string, Buffer | null>) {
  const fallback = await onWhite();

  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const file = url in files ? files[url] : fallback;
      return file ? new Response(new Uint8Array(file)) : new Response(null, { status: 404 });
    }),
  );
}

/** Every page, as the CLI walks them. */
async function repairAll(apply: boolean) {
  const transparent: string[] = [];
  const unreadable: string[] = [];
  let after: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the one before.
    const page = await repairPictureBackgrounds({ after, apply });

    if (page.status !== "ready") {
      throw new Error(`The repair refused the login: ${page.status}`);
    }

    transparent.push(...page.transparent);
    unreadable.push(...page.unreadable);
    after = page.next ?? undefined;
  } while (after);

  return { transparent, unreadable };
}

async function readUploadedPicture(): Promise<Stats> {
  const [, body] = vi.mocked(put).mock.calls.at(-1) ?? [];

  if (!Buffer.isBuffer(body)) {
    throw new TypeError("No picture was uploaded.");
  }

  return sharp(body).stats();
}

describe(repairPictureBackgrounds, () => {
  it("stores a transparent picture on white as a new file and leaves an opaque one alone", async () => {
    const transparent = await mediaAssetFixture();
    const opaque = await mediaAssetFixture();
    const gone = await mediaAssetFixture();

    await serveStored({
      [gone.url]: null,
      [opaque.url]: await onWhite(),
      [transparent.url]: await cutout(),
    });

    storeBlobUploads();

    await signInStaff([STAFF_READ_SCOPE]);
    const preview = await repairAll(false);

    expect(preview.transparent).toContain(transparent.id);
    expect(preview.transparent).not.toContain(opaque.id);
    expect(preview.unreadable).toContain(gone.id);

    await expect(repairPictureBackgrounds({ apply: true })).resolves.toStrictEqual({
      status: "missingScope",
    });

    expect(put).not.toHaveBeenCalled();

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);
    await repairAll(true);

    const [repaired, untouched] = await Promise.all([
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: transparent.id } }),
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: opaque.id } }),
    ]);

    expect(repaired.url).not.toBe(transparent.url);
    expect(untouched.url).toBe(opaque.url);
    await expect(readUploadedPicture()).resolves.toMatchObject({ isOpaque: true });
  });

  it("keeps a redraw stored while the repair ran", async () => {
    const picture = await mediaAssetFixture();
    const redrawUrl = "https://blob.test/redraw.webp";
    await serveStored({ [picture.url]: await cutout() });
    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);

    vi.mocked(put).mockImplementation(async (pathname) => {
      await prisma.mediaAsset.update({ data: { url: redrawUrl }, where: { id: picture.id } });
      return storedAt({ pathname, url: `https://blob.test/${pathname}` });
    });

    await repairAll(true);

    await expect(
      prisma.mediaAsset.findUniqueOrThrow({ where: { id: picture.id } }),
    ).resolves.toMatchObject({ url: redrawUrl });

    expect(del).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/blob\.test\//u));
  });

  it("deletes the old file of a picture moved from a guest, which the account's deletion can't find", async () => {
    const [guest, account] = await Promise.all([userFixture(), userFixture()]);
    const guestFile = `${getPrivateImageFolder(guest.id)}step.webp`;
    const url = `https://store.private.blob.vercel-storage.com/${guestFile}`;
    const picture = await mediaAssetFixture({ ownerId: account.id, url });

    keepPrivateBlobsInMemory({ [guestFile]: { bytes: await cutout(), contentType: "image/webp" } });
    await serveStored({});
    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);

    await repairAll(true);

    const repaired = await prisma.mediaAsset.findUniqueOrThrow({ where: { id: picture.id } });

    expect(repaired.url.startsWith(getPrivateImageFolder(account.id))).toBe(true);
    expect(del).toHaveBeenCalledWith(url, expect.anything());
  });
});
