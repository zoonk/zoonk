import { expect, test } from "vitest";
import { overlayOf } from "./prove-overlay.mts";

test("the base gets the test and the test helpers the branch changed, never product code or runner setup", () => {
  const overlay = overlayOf({
    nameStatus: [
      "M\tapps/main/e2e/answers.test.ts",
      "A\tpackages/testing/src/fixtures/answers.ts",
      "M\tapps/main/e2e/global-setup.ts",
      "M\tapps/main/e2e/prepare-data.ts",
      "M\tapps/main/playwright.config.ts",
      "M\tpackages/core/src/answers/save-answer.ts",
      "M\tpackages/player/src/_browser-tests/fixtures.ts",
      "D\tapps/main/e2e/old-helper.ts",
      "D\tpackages/core/src/answers/old.ts",
    ].join("\n"),
    target: "apps/main/e2e/answers.test.ts",
    untracked: ["packages/core/src/answers/one-off.test.ts", "notes.md"],
  });

  expect(overlay).toStrictEqual({
    copy: [
      "apps/main/e2e/answers.test.ts",
      "packages/core/src/answers/one-off.test.ts",
      "packages/player/src/_browser-tests/fixtures.ts",
      "packages/testing/src/fixtures/answers.ts",
    ],
    remove: ["apps/main/e2e/old-helper.ts"],
  });
});
