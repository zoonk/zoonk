import { GraduationCapIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import { getLucideIconNodes } from "./lucide-icon-nodes";

describe(getLucideIconNodes, () => {
  it("reads the shapes lucide draws for an icon", () => {
    const shapes = getLucideIconNodes(GraduationCapIcon).map(([tag, attributes]) => [
      tag,
      attributes.d,
    ]);

    expect(shapes).toStrictEqual([
      ["path", expect.stringMatching(/^M21\.42 10\.922/u)],
      ["path", "M22 10v6"],
      ["path", "M6 12.5V16a6 3 0 0 0 12 0v-3.5"],
    ]);
  });
});
