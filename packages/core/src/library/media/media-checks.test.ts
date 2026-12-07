import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import {
  discardUnshownFile,
  findOwedMediaCheck,
  listOwedMediaChecks,
  recordFailedMediaCheck,
} from "./media-checks";

describe(findOwedMediaCheck, () => {
  it("owes a stored picture's check until it failed three times, counting a retried failure once", async () => {
    const { id: assetId } = await mediaAssetFixture({ checkFailures: 1, checkOwedAt: new Date() });

    await expect(findOwedMediaCheck({ assetId, kind: "image" })).resolves.toStrictEqual({
      checkFailures: 1,
    });

    await recordFailedMediaCheck({ assetId, checkFailures: 1 });
    await recordFailedMediaCheck({ assetId, checkFailures: 1 });

    await expect(findOwedMediaCheck({ assetId, kind: "image" })).resolves.toStrictEqual({
      checkFailures: 2,
    });

    await recordFailedMediaCheck({ assetId, checkFailures: 2 });

    await expect(findOwedMediaCheck({ assetId, kind: "image" })).resolves.toBeNull();
  });

  it("owes nothing for one that was checked, is gone or is of the other kind", async () => {
    const [checked, clip] = await Promise.all([
      mediaAssetFixture({ checkOwedAt: null }),
      mediaAssetFixture({ checkOwedAt: new Date(), kind: "audio" }),
    ]);

    await expect(findOwedMediaCheck({ assetId: checked.id, kind: "image" })).resolves.toBeNull();
    await expect(findOwedMediaCheck({ assetId: randomUUID(), kind: "image" })).resolves.toBeNull();
    await expect(findOwedMediaCheck({ assetId: clip.id, kind: "image" })).resolves.toBeNull();

    await expect(findOwedMediaCheck({ assetId: clip.id, kind: "audio" })).resolves.toStrictEqual({
      checkFailures: 0,
    });
  });
});

describe(listOwedMediaChecks, () => {
  it("lists one kind still owing a check, longest-owed first, leaving checked ones and those whose checks kept failing", async () => {
    const now = Date.now();

    const [older, newer, checked, failing, clip] = await Promise.all([
      mediaAssetFixture({ checkOwedAt: new Date(now - 30 * MS_PER_DAY) }),
      mediaAssetFixture({ checkFailures: 2, checkOwedAt: new Date(now - 29 * MS_PER_DAY) }),
      mediaAssetFixture({ checkOwedAt: null }),
      mediaAssetFixture({ checkFailures: 3, checkOwedAt: new Date(now - 31 * MS_PER_DAY) }),
      mediaAssetFixture({ checkOwedAt: new Date(now - 32 * MS_PER_DAY), kind: "audio" }),
    ]);

    const pictures = await listOwedMediaChecks("image");

    expect(pictures.filter((id) => id === older.id || id === newer.id)).toStrictEqual([
      older.id,
      newer.id,
    ]);

    expect(pictures).not.toContain(checked.id);
    expect(pictures).not.toContain(failing.id);
    expect(pictures).not.toContain(clip.id);

    await expect(listOwedMediaChecks("audio")).resolves.toContain(clip.id);
  });
});

describe(discardUnshownFile, () => {
  it("deletes a file no picture or clip shows, and keeps one that's shown", async () => {
    const shown = await mediaAssetFixture();
    const unshown = `https://blob.test/${randomUUID()}.webp`;

    await discardUnshownFile({ url: shown.url });
    await discardUnshownFile({ url: unshown });

    expect(del).toHaveBeenCalledExactlyOnceWith(unshown);
  });
});
