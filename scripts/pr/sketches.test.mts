import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";
import { sha256 } from "./check-fixture.mts";
import { readManifest } from "./media.mts";
import { capturedScreens } from "./scan-fixture.mts";
import { recordSketch, sketchesIn } from "./sketches.mts";

describe("pr:media sketch", () => {
  it("records a sketch as the sketch of the screens its after pictures show, and keeps them when named again", async () => {
    const { folder, repository } = await capturedScreens([
      { file: "update.png" },
      { file: "update-android.png" },
    ]);

    const drawn = join(repository, "update-sketch.png");
    const to = join(repository, "sketch");
    writeFileSync(drawn, "the sketch");

    const record = async (picture: string) =>
      recordSketch({ pictures: [join(folder, picture)], sketch: drawn, to });

    await record("update.png");
    const { path, screens } = await record("update-android.png");

    assert.equal(path, join(to, "update-sketch.png"));
    assert.deepEqual(screens, ["update", "update-android"]);

    const bytes = sha256("the sketch");

    assert.deepEqual(sketchesIn(to, (await readManifest(to)) ?? []), [
      { path, screen: "update", sha256: bytes },
      { path, screen: "update-android", sha256: bytes },
    ]);

    await assert.rejects(record("nothing.png"), /No capture records these as after pictures/u);

    await assert.rejects(
      recordSketch({ pictures: [join(folder, "update.png")], sketch: "sketch.html", to }),
      /Name the sketch's picture, the \.png/u,
    );
  });

  it("refuses the built screen's own picture, a folder of captures and another screen's sketch under one name, and takes a redraw", async () => {
    const { folder, repository } = await capturedScreens([
      { file: "update.png" },
      { file: "goal.png" },
    ]);

    const drawn = join(repository, "sketch.png");
    const to = join(repository, "sketch");
    const update = join(folder, "update.png");
    writeFileSync(drawn, "the update screen");

    await assert.rejects(
      recordSketch({ pictures: [update], sketch: update, to }),
      /is the built screen's own picture/u,
    );

    await assert.rejects(
      recordSketch({ pictures: [update], sketch: drawn, to: folder }),
      /holds captures\. Sketches go in a folder of their own/u,
    );

    const captures = await readManifest(folder);

    assert.equal(captures?.length, 2);
    await recordSketch({ pictures: [update], sketch: drawn, to });
    writeFileSync(drawn, "the goal screen");

    await assert.rejects(
      recordSketch({ pictures: [join(folder, "goal.png")], sketch: drawn, to }),
      /Another screen's sketch is already recorded as sketch\.png/u,
    );

    const { path, screens } = await recordSketch({ pictures: [update], sketch: drawn, to });

    assert.deepEqual(screens, ["update"]);
    assert.equal(readFileSync(path, "utf8"), "the goal screen");
  });

  it("replaces a screen's sketch when a new one is recorded for it, and drops one left drawing nothing", async () => {
    const { folder, repository } = await capturedScreens([
      { file: "update.png" },
      { file: "goal.png" },
    ]);

    const [first, second] = ["first.png", "second.png"].map((file) => join(repository, file));
    const to = join(repository, "sketch");
    writeFileSync(first ?? "", "the first sketch");
    writeFileSync(second ?? "", "the second sketch");
    const update = join(folder, "update.png");
    const goal = join(folder, "goal.png");

    await recordSketch({ pictures: [update, goal], sketch: first ?? "", to });
    await recordSketch({ pictures: [update], sketch: second ?? "", to });

    const screens = async () =>
      sketchesIn(to, (await readManifest(to)) ?? []).map(({ path, screen }) => [screen, path]);

    assert.deepEqual(await screens(), [
      ["goal", join(to, "first.png")],
      ["update", join(to, "second.png")],
    ]);

    await recordSketch({ pictures: [goal], sketch: second ?? "", to });

    assert.deepEqual(await screens(), [
      ["update", join(to, "second.png")],
      ["goal", join(to, "second.png")],
    ]);

    assert.ok(!existsSync(join(to, "first.png")));
  });
});
