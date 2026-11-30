import { globSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, test } from "vitest";

const androidDirectory = resolve(import.meta.dirname, "..");
const pointerInput = /\b(?:performClick|performTouchInput)\s*[({]/u;

test("uses semantics clicks to set up Android review renders", () => {
  const files = globSync(
    "{app,api,lint-checks,build-logic/*,core/*,feature/*}/src/**/*Screenshots*.kt",
    { cwd: androidDirectory },
  );

  expect(files.length).toBeGreaterThan(0);

  const violations = files.filter((file) =>
    pointerInput.test(readFileSync(join(androidDirectory, file), "utf8")),
  );

  expect(
    violations,
    "Use tapForRender() in *Screenshots*.kt. Pointer input can leave an animated press ripple in the capture.",
  ).toStrictEqual([]);
});
