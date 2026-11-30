import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, onTestFinished, test } from "vitest";
import { navigationFramesFolder } from "./navigation-frames.mts";

test("gives long hops distinct, readable folder names that fit on disk", () => {
  const from = `/library/${"long-path-".repeat(40)}from`;
  const to = `/today/${"another-path-".repeat(40)}`;
  const directory = mkdtempSync(join(tmpdir(), "zoonk-navigation-"));
  onTestFinished(() => rmSync(directory, { force: true, recursive: true }));

  const folder = navigationFramesFolder({
    from,
    mode: "noPrefetch",
    to,
    viewport: "tablet-landscape",
  });

  const alternate = navigationFramesFolder({
    from,
    mode: "noPrefetch",
    to: `${to}alternate`,
    viewport: "tablet-landscape",
  });

  expect(folder).toMatch(/^tablet-landscape-noPrefetch-library-.*-to-today-.*-frames$/u);
  expect(folder).not.toBe(alternate);
  expect(() => mkdirSync(join(directory, folder))).not.toThrow();
});
