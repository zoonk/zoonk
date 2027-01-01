import { describe, expect, it } from "vitest";
import { toActionUrl, toShownAddress } from "./action-address";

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
    "https://example.com/",
    "https://example.com/start/",
    "https://example.com/open?next=/workspace/",
    "mailto:oi@example.com",
  ])("still leads to %s once someone saves it as it's shown", (url) => {
    expect(toActionUrl(toShownAddress(url))).toBe(url);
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
