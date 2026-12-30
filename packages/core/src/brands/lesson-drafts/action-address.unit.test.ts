import { describe, expect, it } from "vitest";
import { toActionUrl } from "./action-address";

describe("where a lesson's button goes", () => {
  it.each([
    ["example.com/start", "https://example.com/start"],
    ["http://example.com", "https://example.com/"],
    ["oi@example.com", "mailto:oi@example.com"],
    ["+55 (11) 91234-5678", "tel:+5511912345678"],
  ])("opens %s", (typed, url) => {
    expect(toActionUrl(typed)).toBe(url);
  });

  it.each([
    "",
    "example",
    "example.",
    "data:text/html,x",
    "https://bank.com@evil.com",
    "two words.com",
  ])("refuses %j", (typed) => {
    expect(toActionUrl(typed)).toBeNull();
  });
});
