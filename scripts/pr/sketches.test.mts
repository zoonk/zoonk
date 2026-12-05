import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "vitest";
import { readManifest } from "./media.mts";
import { capturedScreens } from "./scan-fixture.mts";
import { recordSketch } from "./sketches.mts";

describe("pr:media sketch", () => {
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
});
