import { describe, expect, it } from "vitest";
import { isWebUrl } from "./is-web-url";

describe(isWebUrl, () => {
  it.each(["https://example.com/a?b=c#d", "http://example.com", "https://müller.example/x"])(
    "takes %s",
    (value) => {
      expect(isWebUrl(value)).toBe(true);
    },
  );

  it.each([
    ...[
      "javascript",
      "JaVaScRiPt",
      "java\tscript",
      "\u0001javascript",
      " javascript",
      "data",
      "vbscript",
    ].map((scheme) => `${scheme}:alert(1)`),
    "blob:https://example.com/1",
    "file:///etc/passwd",
    "//example.com",
    "https://",
    "https://bank.example@evil.example/",
    "https://example\u200B.com",
  ])("refuses %j", (value) => {
    expect(isWebUrl(value)).toBe(false);
  });
});
