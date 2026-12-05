import { describe, expect, it } from "vitest";
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, isUsernameSyntaxValid } from "./username-rules";
import { isUsernameAllowed } from "./username-validator";

describe(isUsernameSyntaxValid, () => {
  it("blocks usernames outside the length range", () => {
    expect(isUsernameSyntaxValid("a".repeat(USERNAME_MIN_LENGTH - 1))).toBe(false);
    expect(isUsernameSyntaxValid("a".repeat(USERNAME_MAX_LENGTH + 1))).toBe(false);
  });

  it("blocks characters that are unsafe in profile URLs and mentions", () => {
    expect(isUsernameSyntaxValid("john doe")).toBe(false);
    expect(isUsernameSyntaxValid("john/doe")).toBe(false);
    expect(isUsernameSyntaxValid("<tag>")).toBe(false);
    expect(isUsernameSyntaxValid("john-doe")).toBe(false);
    expect(isUsernameSyntaxValid("john.doe")).toBe(false);
  });
});

describe(isUsernameAllowed, () => {
  describe("reserved usernames", () => {
    it("blocks exact reserved names", () => {
      expect(isUsernameAllowed("admin")).toBe(false);
      expect(isUsernameAllowed("root")).toBe(false);
      expect(isUsernameAllowed("support")).toBe(false);
      expect(isUsernameAllowed("api")).toBe(false);
    });

    it("blocks reserved names case-insensitively", () => {
      expect(isUsernameAllowed("Admin")).toBe(false);
      expect(isUsernameAllowed("ADMIN")).toBe(false);
      expect(isUsernameAllowed("Root")).toBe(false);
    });
  });

  describe("valid usernames", () => {
    it("allows common names", () => {
      expect(isUsernameAllowed("johndoe")).toBe(true);
      expect(isUsernameAllowed("alice_bob")).toBe(true);
      expect(isUsernameAllowed("sarah42")).toBe(true);
      expect(isUsernameAllowed("marcos")).toBe(true);
      expect(isUsernameAllowed("pierre")).toBe(true);
    });

    it("allows usernames that contain reserved words as substrings", () => {
      expect(isUsernameAllowed("myadmin2")).toBe(true);
      expect(isUsernameAllowed("superdog")).toBe(true);
    });
  });
});
