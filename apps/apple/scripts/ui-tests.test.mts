import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const apple = path.resolve(import.meta.dirname, "..");

function filesWith(pattern: string, isWrong: (source: string) => boolean) {
  return globSync(pattern, { cwd: apple }).filter((file) =>
    isWrong(readFileSync(path.join(apple, file), "utf8")),
  );
}

// XCTest waits 30 seconds for what a test left behind, and then loses the app of the test that runs by then.
describe("a UI test leaves nothing for XCTest to wait for", () => {
  it("captures screenshots, since a video can take longer than that to stop", () => {
    const recording = filesWith(
      "Zoonk.xcodeproj/xcshareddata/xcschemes/*.xcscheme",
      (source) =>
        source.includes("UITests.xctest") &&
        !source.includes('preferredScreenCaptureFormat = "screenshots"'),
    );

    expect(
      recording,
      'Set preferredScreenCaptureFormat = "screenshots" on its TestAction',
    ).toStrictEqual([]);
  });

  it("takes no pictures beside a test's own, which a slow machine is still at by then", () => {
    const own = new Set(
      filesWith("*UITests/**/*.swift", (source) => source.includes("Attachment.record(")).map(
        (file) => file.split("UITests")[0],
      ),
    );

    const doubled = filesWith(
      "Zoonk.xcodeproj/xcshareddata/xcschemes/*.xcscheme",
      (source) => !source.includes('systemAttachmentLifetime = "keepNever"'),
    ).filter((file) => own.has(path.basename(file, ".xcscheme")));

    expect(doubled, 'Set systemAttachmentLifetime = "keepNever" on its TestAction').toStrictEqual(
      [],
    );
  });

  it("closes the app before it opens a link", () => {
    const opening = filesWith("*UITests/**/*.swift", (source) =>
      /(?<!app\.terminate\(\)\s*)\bapp\.open\(/u.test(source),
    );

    expect(opening, "Call app.terminate() on the line before app.open(url)").toStrictEqual([]);
  });
});
