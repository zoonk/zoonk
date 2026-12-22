import { expect, test } from "vitest";
import { exportListProblems } from "./export-lists.mts";

test("rejects an alias, an export whose file is gone and a wildcard over core's list", () => {
  const exports = {
    "./*": "./src/*.ts",
    "./audio/speech-clip": "./src/audio/request-speech-clip.ts",
    "./gone": "./src/gone.ts",
  };

  const problems = exportListProblems(
    { exports, name: "@zoonk/core" },
    (target) => target !== "./src/gone.ts",
  );

  expect(problems).toStrictEqual([
    expect.stringContaining('"./*" exports new files automatically'),
    expect.stringContaining('"./audio/speech-clip" must be "./audio/request-speech-clip"'),
    expect.stringContaining('"./gone" points at ./src/gone.ts, which doesn\'t exist'),
  ]);

  expect(
    exportListProblems({ exports: { "./*": "./src/*.ts" }, name: "@zoonk/utils" }, () => true),
  ).toStrictEqual([]);
});
