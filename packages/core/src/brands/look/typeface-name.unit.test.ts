import { describe, expect, it } from "vitest";
import { readTypefaceName } from "./typeface-name";

describe(readTypefaceName, () => {
  it.each([
    ["Halden-Regular.woff2", "Halden"],
    ["HaldenText-SemiBoldItalic.otf", "Halden Text"],
    ["halden_extra-bold_webfont.woff", "halden"],
    ["Halden[opsz,wght].ttf", "Halden"],
    ["Halden-VariableFont_opsz,wght.ttf", "Halden"],
    ["Blackbird-Black.ttf", "Blackbird"],
    ["Bold.ttf", "Bold"],
  ])("calls %s what a person does: %s", (file, name) => {
    expect(readTypefaceName(file)).toBe(name);
  });
});
