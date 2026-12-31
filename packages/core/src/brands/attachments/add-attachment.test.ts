import { randomUUID } from "node:crypto";
import { issueSignedToken, presignUrl } from "@vercel/blob";
import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it, vi } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { readOwnFile } from "../../files/read-own-file";
import { clipOf, playingOnly, sendFiles, shot } from "./_test-utils/attachment-files";
import { addAttachment, createAttachmentUpload } from "./add-attachment";
import { deleteExpiredAttachments } from "./delete-expired-attachments";

vi.mock("@vercel/blob");

/** A company that pays nothing yet, and someone on its team. */
async function company() {
  const { organization } = await brandSiteFixture({ site: { state: "ready" } });
  const { user } = await brandMemberFixture({ organizationId: organization.id, role: "member" });
  return { organizationId: organization.id, user };
}

describe(createAttachmentUpload, () => {
  it("gives a team a place for one file of one kind, and nobody else", async () => {
    const [ours, theirs] = await Promise.all([company(), company()]);
    const { organizationId } = ours;
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");

    vi.mocked(presignUrl).mockResolvedValue({ presignedUrl: "https://store.test/put" } as Awaited<
      ReturnType<typeof presignUrl>
    >);

    const ask = () =>
      createAttachmentUpload({ input: { contentType: "video/mp4" }, organizationId });

    await signInAs(theirs.user);

    await expect(ask()).resolves.toStrictEqual({ status: "notFound" });

    await signInAs(ours.user);

    await expect(ask()).resolves.toMatchObject({
      status: "ready",
      upload: {
        pathname: expect.stringMatching(new RegExp(`^sources/${organizationId}/.+\\.mp4$`, "u")),
      },
    });

    expect(issueSignedToken).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        allowedContentTypes: ["video/mp4"],
        maximumSizeInBytes: 8_388_608,
      }),
    );
  });
});

describe(addAttachment, () => {
  it("keeps a clip and its frame to the team, once, however often it's sent", async () => {
    const [ours, theirs] = await Promise.all([company(), company()]);
    const { organizationId } = ours;
    await signInAs(ours.user);

    const { blobs, sent } = sendFiles(organizationId, {
      clip: await clipOf(3),
      picture: await shot({ height: 1600, width: 2000 }),
    });

    const input = { ...sent, id: randomUUID() };
    const added = await addAttachment({ input, organizationId });

    if (added.status !== "added") {
      throw new Error(`Expected a picture, got ${added.status}`);
    }

    expect(added.attachment).toMatchObject({
      clip: { durationMs: 3000 },
      height: 1280,
      id: input.id,
      width: 1600,
    });

    expect(sent.picture && blobs.has(sent.picture)).toBe(false);
    await expect(addAttachment({ input, organizationId })).resolves.toStrictEqual(added);

    const kept = await db.query.brandAttachments.findFirst({ where: { id: input.id } });
    const pathname = kept?.clipUrl ?? "";

    // The real store answers a whole address, which the file's own path ends.
    await db
      .update(tables.brandAttachments)
      .set({ clipUrl: `https://store.private.blob.vercel-storage.com/${pathname}` })
      .where(eq(tables.brandAttachments.id, input.id));

    const read = () => readOwnFile({ ifNoneMatch: null, pathname });

    await expect(read()).resolves.toMatchObject({ contentType: "video/webm", status: "ready" });

    await signInAs(theirs.user);

    await expect(read()).resolves.toStrictEqual({ status: "notFound" });

    await expect(addAttachment({ input, organizationId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("refuses what a lesson can't show, and a file that isn't theirs to use", async () => {
    const [ours, theirs] = await Promise.all([company(), company()]);
    const { organizationId } = ours;
    await signInAs(ours.user);
    const picture = await shot();

    const add = async (files: Record<string, Uint8Array>) =>
      addAttachment({ input: sendFiles(organizationId, files).sent, organizationId });

    await expect(add({ picture: await shot({ height: 50, width: 90 }) })).resolves.toStrictEqual({
      status: "tooSmall",
    });

    await expect(add({ picture: Buffer.from("<svg onload=alert(1)>") })).resolves.toStrictEqual({
      status: "unreadable",
    });

    await expect(add({ clip: picture, picture })).resolves.toStrictEqual({
      status: "clipUnreadable",
    });

    await expect(add({ clip: await clipOf(11), picture })).resolves.toStrictEqual({
      status: "clipTooLong",
    });

    await expect(
      add({ clip: await clipOf(3), picture: await shot({ height: 1000 }) }),
    ).resolves.toStrictEqual({ status: "pictureNotFromClip" });

    const { sent } = sendFiles(theirs.organizationId, { picture });

    await expect(addAttachment({ input: sent, organizationId })).resolves.toStrictEqual({
      status: "invalid",
    });
  });
});

describe("a clip someone cut before sending it", () => {
  it("is refused while what they cut is still inside, and kept once it isn't", async () => {
    const { organizationId, user } = await company();
    await signInAs(user);
    const picture = await shot();

    const add = async (clip: Uint8Array) =>
      addAttachment({ input: sendFiles(organizationId, { clip, picture }).sent, organizationId });

    const start = await clipOf(5, { cut: 2 });
    const middle = await clipOf(5, { cut: 0.5 });

    await expect(add(start)).resolves.toStrictEqual({ status: "clipTrimmed" });

    await expect(add(playingOnly(2, middle))).resolves.toStrictEqual({ status: "clipTrimmed" });

    await expect(add(await clipOf(3))).resolves.toMatchObject({ status: "added" });
  });
});

describe(deleteExpiredAttachments, () => {
  it("deletes a picture nothing took, files and all, and none that waits for approval", async () => {
    const { organizationId, user } = await company();
    await signInAs(user);

    const { blobs, sent } = sendFiles(organizationId, {
      first: await shot(),
      second: await shot(),
    });

    const ids = [randomUUID(), randomUUID()] as const;

    await addAttachment({ input: { id: ids[0], picture: sent.first }, organizationId });
    await addAttachment({ input: { id: ids[1], picture: sent.second }, organizationId });

    await db
      .update(tables.brandAttachments)
      .set({ expiresAt: new Date(0) })
      .where(eq(tables.brandAttachments.organizationId, organizationId));

    await db
      .update(tables.brandAttachments)
      .set({ batchId: randomUUID() })
      .where(eq(tables.brandAttachments.id, ids[1]));

    await deleteExpiredAttachments();

    const left = await db.query.brandAttachments.findMany({ where: { organizationId } });

    expect(left).toMatchObject([{ id: ids[1] }]);

    expect([...blobs.keys()].filter((key) => key.includes(organizationId))).toStrictEqual([
      left[0]?.url,
    ]);
  });
});
