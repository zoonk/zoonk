import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SANDBOX_LANGUAGE_IDS } from "./programs/program-languages";
import { sandboxBaseName } from "./programs/sandbox-bases";

describe(sandboxBaseName, () => {
  it("records every base the API can fork, including retired languages", () => {
    const file = new URL("../../../../../scripts/deploy/sandbox-bases.json", import.meta.url);

    expect(JSON.parse(readFileSync(file, "utf8"))).toStrictEqual(
      SANDBOX_LANGUAGE_IDS.map((language) => sandboxBaseName(language)),
    );
  });
});
