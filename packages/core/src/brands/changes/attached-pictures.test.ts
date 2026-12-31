import { db, eq, tables } from "@zoonk/db";
import { revalidateTag } from "next/cache";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { signBrandChanges, signInAs, signInWithPasskey } from "../../_test-utils/brand-member";
import { logInCommandLine, sendNoToken } from "../../_test-utils/brand-tool";
import { type CompanyWorld, companyWorld } from "../../_test-utils/company-world";
import { siteTag } from "../../cache/tags";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { clipOf, sendFiles, shot } from "../attachments/_test-utils/attachment-files";
import { addAttachment } from "../attachments/add-attachment";
import { approveBrandChanges, withdrawBrandChanges } from "./decide-brand-changes";
import { getBrandChangeReview } from "./get-brand-change-review";
import { proposeBrandChanges } from "./propose-brand-changes";
import { undoBrandChanges } from "./publish-brand-changes";

vi.mock("@vercel/blob");

/** The company's AI sends a picture that moves, unless it's `still`, through its own login. */
async function attach({ organizationId, owner }: CompanyWorld, { still = false } = {}) {
  await logInCommandLine(owner);

  const files: Record<string, Uint8Array> = {
    picture: await shot(),
    ...(!still && { clip: await clipOf(2) }),
  };

  const { blobs, sent } = sendFiles(organizationId, files);

  const added = await addAttachment({ input: sent, organizationId });
  sendNoToken();

  if (added.status !== "added") {
    throw new Error(`Expected a picture, got ${added.status}`);
  }

  const { id } = added.attachment;
  const row = await db.query.brandAttachments.findFirst({ where: { id } });
  return { blobs, id, url: row?.url ?? "" };
}

const HALF = { height: 0.5, width: 0.5, x: 0.5, y: 0.25 };

type Shown = {
  /** The part of it to show. */
  frame?: typeof HALF;
  /** Named like a picture a lesson already has. */
  isLive?: boolean;
};

async function suggest(
  { lessonId, organizationId, owner }: CompanyWorld,
  id: string,
  { frame, isLive = false }: Shown = {},
) {
  await logInCommandLine(owner);
  const alt = "The invoice, sent";

  const steps = await db.query.steps.findMany({
    orderBy: { position: "asc" },
    where: { lessonId, ...CURRENT_STEPS },
  });

  const result = await proposeBrandChanges({
    input: {
      fixes: [
        {
          changes: [
            {
              id: lessonId,
              model: "Lesson",
              setScreens: {
                screens: [
                  ...steps.map((step) => ({ id: step.id })),
                  {
                    ...(isLive ? { mediaAssetId: id } : { attachment: { alt, id } }),
                    content: {
                      ...(isLive && { image: { alt, prompt: id } }),
                      ...(frame && { frame }),
                      ring: { height: 0.1, width: 0.2, x: 0.5, y: 0.5 },
                      text: "Press **Send**.",
                    },
                    kind: "explanation",
                  },
                ],
                version: steps[0]?.version ?? 0,
              },
            },
          ],
        },
      ],
    },
    organizationId,
  });

  sendNoToken();
  return result;
}

async function suggested(world: CompanyWorld, id: string, shown?: Shown): Promise<string> {
  const result = await suggest(world, id, shown);

  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, got ${JSON.stringify(result)}`);
  }

  return result.batchId;
}

async function approve({ organizationId, owner }: CompanyWorld, batchId: string) {
  const key = await signInWithPasskey(owner);
  return approveBrandChanges(await signBrandChanges({ batchId, key, organizationId }));
}

describe("a real picture a company's AI puts on a screen", () => {
  it("goes live exactly as it was reviewed, and an undo takes it off", async () => {
    const world = await companyWorld();
    const { blobs, id, url } = await attach(world);
    const reviewed = blobs.get(url)?.bytes;
    const batchId = await suggested(world, id);

    await signInAs(world.owner);

    await expect(getBrandChangeReview({ batchId })).resolves.toMatchObject({
      changes: [
        {
          items: [
            {
              change: "added",
              picture: { after: { clipUrl: expect.stringMatching(/\.webm$/u), url } },
            },
          ],
          media: "ready",
        },
      ],
      mediaCents: 0,
    });

    await expect(approve(world, batchId)).resolves.toMatchObject({
      fixes: [{ status: "applied" }],
    });

    // The company's page lists the lesson by its first picture.
    expect(revalidateTag).toHaveBeenCalledWith(siteTag(world.organizationId), { expire: 0 });

    const [asset, sent, shown] = await Promise.all([
      db.query.mediaAssets.findFirst({ where: { id } }),
      db.query.brandAttachments.findFirst({ where: { id } }),
      db.$count(tables.steps, eq(tables.steps.mediaAssetId, id)),
    ]);

    expect(asset).toMatchObject({
      durationMs: 2000,
      organizationId: world.organizationId,
      visibility: "public",
    });

    expect(asset?.url).not.toBe(url);
    expect(blobs.get(asset?.url ?? "")?.bytes).toStrictEqual(reviewed);
    expect(sent).toMatchObject({ batchId: null, expiresAt: expect.any(Date) });
    expect(shown).toBe(1);

    await expect(
      undoBrandChanges({ input: { batchId }, organizationId: world.organizationId }),
    ).resolves.toMatchObject({ fixes: [{ status: "applied" }], status: "published" });

    await expect(
      db.query.steps.findFirst({
        where: { lessonId: world.lessonId, mediaAssetId: id, ...CURRENT_STEPS },
      }),
    ).resolves.toBeUndefined();
  });

  it("shows whoever approves it, and everyone after, only the part it was cropped to", async () => {
    const world = await companyWorld();
    const { blobs, id } = await attach(world, { still: true });

    // Named another way, it isn't cut, so it's refused.
    await expect(suggest(world, id, { frame: HALF, isLive: true })).resolves.toMatchObject({
      message: expect.stringContaining("cut off"),
      status: "invalid",
    });

    const batchId = await suggested(world, id, { frame: HALF });
    await signInAs(world.owner);
    const review = await getBrandChangeReview({ batchId });

    expect(review).toMatchObject({
      changes: [
        {
          items: [
            {
              picture: {
                after: {
                  frame: null,
                  height: 400,
                  ring: { height: 0.2, width: 0.4, x: 0, y: 0.5 },
                  width: 500,
                },
              },
            },
          ],
        },
      ],
    });

    await approve(world, batchId);

    const step = await db.query.steps.findFirst({
      orderBy: { position: "desc" },
      where: { lessonId: world.lessonId, ...CURRENT_STEPS },
      with: { mediaAsset: true },
    });

    await expect(
      sharp(blobs.get(step?.mediaAsset?.url ?? "")?.bytes).metadata(),
    ).resolves.toMatchObject({ height: 400, width: 500 });

    // The whole picture is still the team's own, for another lesson.
    await expect(db.query.mediaAssets.findFirst({ where: { id } })).resolves.toBeUndefined();
  });

  it("refuses a clip cropped only in how it's shown, since anyone could find the rest", async () => {
    const world = await companyWorld();
    const { id } = await attach(world);

    await expect(suggest(world, id, { frame: HALF })).resolves.toMatchObject({
      message: expect.stringContaining("Crop the clip itself"),
      status: "invalid",
    });
  });

  it("waits for one suggestion at a time, and never on someone else's", async () => {
    const [world, theirs] = await Promise.all([companyWorld(), companyWorld()]);
    const { id } = await attach(world);
    const batchId = await suggested(world, id);

    await expect(suggest(world, id)).resolves.toMatchObject({
      message: expect.stringContaining("another suggestion"),
      status: "invalid",
    });

    await expect(suggest(theirs, id)).resolves.toMatchObject({
      message: expect.stringContaining("Nothing of yours"),
      status: "invalid",
    });

    await signInAs(world.owner);
    await withdrawBrandChanges({ batchId, organizationId: world.organizationId });

    await expect(suggest(world, id)).resolves.toMatchObject({ status: "proposed" });
  });

  it("refuses one that expired, and never shows a file that changed after the review", async () => {
    const world = await companyWorld();
    const { id: old } = await attach(world);

    await db
      .update(tables.brandAttachments)
      .set({ expiresAt: new Date(0) })
      .where(eq(tables.brandAttachments.id, old));

    await expect(suggest(world, old)).resolves.toMatchObject({ status: "invalid" });

    const { blobs, id, url } = await attach(world);
    const batchId = await suggested(world, id);
    blobs.set(url, { bytes: await shot({ height: 400 }), contentType: "image/webp" });
    const files = [...blobs.keys()];

    await expect(approve(world, batchId)).resolves.toMatchObject({ fixes: [{ status: "stale" }] });
    // Nor does its clip, which didn't change, stay where anyone could open it.
    expect([...blobs.keys()]).toStrictEqual(files);
    await expect(db.query.mediaAssets.findFirst({ where: { id } })).resolves.toBeUndefined();
  });
});
