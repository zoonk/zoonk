import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { writeAndroidSdkLocation } from "./android-sdk.mts";

function checkout() {
  const root = mkdtempSync(join(tmpdir(), "android-sdk-"));
  const worktree = join(root, "worktree");
  const sdk = join(root, "sdk");
  mkdirSync(join(worktree, "apps", "android"), { recursive: true });
  mkdirSync(sdk);
  vi.stubEnv("CI", "");
  return { file: join(worktree, "apps", "android", "local.properties"), sdk, worktree };
}

test("a new worktree gets the SDK location so raw ./gradlew finds it", () => {
  const { file, sdk, worktree } = checkout();

  expect(writeAndroidSdkLocation({ sdk, worktree })).toBe(file);
  expect(readFileSync(file, "utf8")).toBe(`sdk.dir=${sdk}\n`);
});

test("a Windows path keeps its backslashes and drive colon", () => {
  const { file, worktree } = checkout();
  const sdk = String.raw`C:\Users\a\AppData\Local\Android\Sdk`;
  mkdirSync(join(worktree, sdk), { recursive: true });

  writeAndroidSdkLocation({ sdk: join(worktree, sdk), worktree });

  expect(readFileSync(file, "utf8")).toContain(String.raw`C\:\\Users\\a`);
});

test("an existing local.properties and a missing SDK are left alone", () => {
  const { file, sdk, worktree } = checkout();
  writeFileSync(file, "sdk.dir=/custom\n");

  expect(writeAndroidSdkLocation({ sdk, worktree })).toBeUndefined();
  expect(readFileSync(file, "utf8")).toBe("sdk.dir=/custom\n");

  const other = checkout();

  expect(
    writeAndroidSdkLocation({ sdk: join(other.sdk, "missing"), worktree: other.worktree }),
  ).toBeUndefined();

  expect(existsSync(other.file)).toBe(false);
});
