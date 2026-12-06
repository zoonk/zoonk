import { describe, expect, it } from "vitest";
import { hasSessionCookie } from "./cookies";

function store(names: string[]) {
  return { has: (name: string) => names.includes(name) };
}

describe(hasSessionCookie, () => {
  it("finds a session cookie by either name", () => {
    expect(hasSessionCookie(store(["better-auth.session_token"]))).toBe(true);
    expect(hasSessionCookie(store(["__Secure-better-auth.session_token"]))).toBe(true);
    expect(hasSessionCookie(store(["NEXT_LOCALE"]))).toBe(false);
  });
});
