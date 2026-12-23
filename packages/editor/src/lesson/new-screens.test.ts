import { safeParseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { describe, expect, it } from "vitest";
import { writeAt } from "./content-paths";
import { cleanContent, findMissing, listLines } from "./layout";
import { NEW_SCREENS, startScreen } from "./new-screens";
import { readScreenBlocks } from "./screen-layout";

describe("a screen someone writes by hand", () => {
  // A closing screen says the lesson's ideas, which aren't its own words.
  it.each(NEW_SCREENS.filter((screen) => screen !== "recap"))(
    "can go live once nothing asked for on it is empty: %s",
    (screen) => {
      const { content, kind } = startScreen(screen);

      const asked = listLines(readScreenBlocks({ content, kind })).filter(
        (line) => !line.isOptional,
      );

      const written = asked.reduce(
        (current, line, index) => writeAt(line.path, `Words ${String(index)}`)(current),
        content,
      );

      const blocks = readScreenBlocks({ content: written, kind });

      expect(findMissing(blocks)).toBeNull();

      const parsed = safeParseStepContent(kind, cleanContent(written, blocks));

      expect(parsed.error?.issues ?? []).toStrictEqual([]);
    },
  );
});
