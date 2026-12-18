import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { readsServedContract } from "./served-contract.mts";

let root = "";

async function repository() {
  root = await mkdtemp(join(tmpdir(), "zoonk-served-contract-test-"));
  const git = (...args: string[]) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init", "--quiet");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  await writeFile(join(root, "openapi.json"), '{"required":["title"]}\n');
  await writeFile(join(root, "app.kt"), "one\n");
  git("add", ".");
  git("commit", "--quiet", "-m", "release");
  git("tag", "v1.0.0");
  return git;
}

describe("A store build's API contract", () => {
  afterEach(async () => {
    await rm(root, { force: true, recursive: true });
  });

  it("must be the one the release production runs serves", async () => {
    const git = await repository();
    const check = () => readsServedContract({ contract: "openapi.json", release: "v1.0.0", root });

    await writeFile(join(root, "app.kt"), "two\n");
    git("commit", "--quiet", "-am", "an app-only fix after the release");

    expect(check()).toBe(true);

    await writeFile(join(root, "openapi.json"), '{"required":["title","rebuild"]}\n');

    expect(check()).toBe(false);

    git("commit", "--quiet", "-am", "a field the release doesn't send");

    expect(check()).toBe(false);
  });
});
