import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "./is-same-origin-request";

describe(isSameOriginRequest, () => {
  it("uses the first forwarded host supplied by the trusted proxy", () => {
    const headers = new Headers({
      host: "internal.example",
      origin: "https://app.zoonk.com",
      "x-forwarded-host": "app.zoonk.com, internal.example",
    });

    expect(isSameOriginRequest(headers)).toBe(true);
  });

  it.each([
    { host: "app.zoonk.com", origin: "https://attacker.example" },
    { host: "app.zoonk.com", origin: "null" },
  ])("rejects untrusted headers %#", ({ host, origin }) => {
    expect(isSameOriginRequest(new Headers({ host, origin }))).toBe(false);
  });
});
