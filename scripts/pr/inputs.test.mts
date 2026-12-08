import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it, onTestFinished } from "vitest";
import { checkFixture, kinds } from "./check-fixture.mts";
import { type BuildInputs, readBuildInputs } from "./inputs.mts";

const COMPILED = ["apps/main/src/app/today/page.tsx", "packages/ui/src/row.tsx"];

const CATALOG = `msgid ""
msgstr ""
"Language: en\\n"

#: src/app/today/page.tsx
msgctxt "a1"
msgid "Today"
msgstr "Today"

#: src/app/admin-only.tsx
msgctxt "b2"
msgid "Sweep"
msgstr "Sweep"
`;

const MANIFEST = JSON.stringify({ name: "main", scripts: { build: "next build" } });

/** A web picture taken at a commit where the catalog and `package.json` already exist. */
function compiledFixture({ build = "build-1" }: { build?: string } = {}) {
  const fixture = checkFixture();
  fixture.commit("apps/main/messages/en.po", CATALOG);
  const start = fixture.commit("apps/main/package.json", MANIFEST);
  const inputs: BuildInputs = { app: "main", build: "build-1", files: COMPILED };
  const item = fixture.shot({ build: { app: "main", commit: start, id: build }, file: "a.png" });
  return { ...fixture, picture: fixture.capture([item], { inputs }) };
}

describe("pr:media check, on a web picture whose build listed what it compiled", () => {
  it("passes changes the build didn't compile, documents, other languages and scripts", async () => {
    const { commit, picture } = compiledFixture();

    commit("packages/ai/src/tasks/plan.ts");
    commit("packages/core/src/workflows/sweep.ts");
    commit("packages/ai/AGENTS.md");
    commit("packages/i18n/.eloqnt/styleguide.de.md");
    commit("apps/main/messages/de.po");
    commit("apps/main/messages/en.po", CATALOG.replace('msgstr "Sweep"', 'msgstr "Clean up"'));
    commit("apps/main/package.json", MANIFEST.replace("next build", "next build --debug"));

    const before = await picture.check();

    assert.deepEqual(before.problems, []);
    commit("packages/ui/src/row.tsx");
    const result = await picture.check();

    assert.deepEqual(kinds(result), ["stale"]);
    assert.match(result.problems[0]?.detail ?? "", /^packages\/ui\/src\/row\.tsx \(\w+ change/u);
  });

  it.each([
    ["the lockfile", "pnpm-lock.yaml", "changed"],
    ["the client instrumentation", "apps/main/src/instrumentation-client.ts", "changed"],
    ["a new MDX page", "apps/main/src/app/notes/page.mdx", "changed"],
    [
      "a dependency",
      "apps/main/package.json",
      MANIFEST.replace('"scripts"', '"dependencies":{},"scripts"'),
    ],
    [
      "a message a compiled file uses",
      "apps/main/messages/en.po",
      CATALOG.replace('msgstr "Today"', 'msgstr "Now"'),
    ],
  ])("fails it after a change to %s", async (_change, path, text) => {
    const { commit, picture } = compiledFixture();

    commit(path, text);

    assert.deepEqual(kinds(await picture.check()), ["stale"]);
  });

  it("holds a picture from another build to every commit to its app and the packages", async () => {
    const { commit, picture } = compiledFixture({ build: "build-2" });

    commit("packages/ai/src/tasks/plan.ts");

    assert.deepEqual(kinds(await picture.check()), ["stale"]);
  });
});

describe("pr:media check, on an Android render", () => {
  it("counts the shared packages only where the Android build reads a file from them", async () => {
    const android = checkFixture();
    const fixtures = "packages/core/src/profile/questions/profile-native-fixtures.json";

    const start = android.commit(
      "apps/android/core/data/build.gradle.kts",
      `val fixtures = rootProject.file("../../${fixtures}")\n`,
    );

    const render = android.shot({
      build: { commit: start, uncommitted: "clean" },
      file: "plan.png",
      platform: "android",
    });

    const picture = android.capture([render]);
    android.commit("packages/core/src/plans/plan.ts");
    const before = await picture.check();

    assert.deepEqual(before.problems, []);
    android.commit(fixtures);
    assert.deepEqual(kinds(await picture.check()), ["stale"]);
  });
});

function git(repository: string, ...args: string[]) {
  execFileSync("git", args, { cwd: repository });
}

const ROW = "packages/ui/src/row.tsx";
const RENAMED_ROW = "packages/ui/src/renamed-row.tsx";
const ROW_ON_MAIN = "heading\n\n\n\nfooter\n";
const PAGE = "apps/main/src/app/today/page.tsx";

function mergeFixture({
  compiled = true,
  incoming = "main heading\n\n\n\nfooter\n",
  rename = false,
  staleMain = false,
} = {}) {
  const fixture = checkFixture();
  const { commit, repository } = fixture;
  commit(ROW, ROW_ON_MAIN);
  const fork = commit(PAGE, "base page");
  git(repository, "branch", "picture");
  git(repository, "switch", "-qc", "upstream");

  if (incoming !== ROW_ON_MAIN) {
    commit(ROW, incoming);
  }

  if (rename) {
    git(repository, "mv", ROW, RENAMED_ROW);
    git(repository, "commit", "-qm", "main renames the row");
  }

  commit("packages/ui/src/another-row.css", "main style");
  git(repository, "update-ref", "refs/remotes/origin/main", staleMain ? fork : "HEAD");
  git(repository, "switch", "-q", "picture");
  commit(ROW, "heading\n\n\n\nPR footer\n");
  const captured = commit(PAGE, "pictured page");
  const build = { app: "main", commit: captured, id: "build-1" };

  const picture = fixture.capture(
    [fixture.shot({ build, file: "a.png" })],
    compiled ? { inputs: { app: "main", build: build.id, files: COMPILED } } : {},
  );

  function merge(conflicts = false) {
    const result = spawnSync("git", ["merge", "--no-edit", "upstream"], { cwd: repository });
    assert.equal(result.status, conflicts ? 1 : 0, result.stdout.toString());
  }

  return { commit, merge, picture, repository };
}

describe("pr:media check, when main moves after a capture", () => {
  it.each([true, false])(
    "keeps the picture through a clean merge (build inputs: %s)",
    async (compiled) => {
      const { merge, picture } = mergeFixture({ compiled });

      merge();

      assert.deepEqual(kinds(await picture.check()), []);
    },
  );

  it("keeps the picture when the merge takes main's version of the conflicting file", async () => {
    const incoming = "heading\n\n\n\nmain footer\n";
    const { commit, merge, picture } = mergeFixture({ incoming });

    merge(true);
    commit(ROW, incoming);

    assert.deepEqual(kinds(await picture.check()), []);
  });

  it("asks for a fresh picture when the conflict resolution changes the pictured code", async () => {
    const { commit, merge, picture } = mergeFixture({ incoming: "heading\n\n\n\nmain footer\n" });

    merge(true);
    commit(ROW, "heading\n\n\n\nresolved footer\n");

    const result = await picture.check();
    assert.deepEqual(kinds(result), ["stale"]);
    assert.match(result.problems[0]?.detail ?? "", /packages\/ui\/src\/row\.tsx/u);
  });

  it("asks for a fresh picture when a merge discards a change that only the PR made", async () => {
    const incoming = "heading\n\n\n\nmain footer\n";
    const { commit, merge, picture, repository } = mergeFixture({ incoming });

    merge(true);
    git(repository, "checkout", "upstream", "--", PAGE);
    commit(ROW, incoming);

    const result = await picture.check();
    assert.deepEqual(kinds(result), ["stale"]);
    assert.match(result.problems[0]?.detail ?? "", /apps\/main\/src\/app\/today\/page\.tsx/u);
  });

  it("asks to fetch main before asking for a retake when the local ref is behind the merge", async () => {
    const { merge, picture, repository } = mergeFixture({ staleMain: true });

    merge();
    assert.deepEqual(kinds(await picture.check()), ["base-unverified"]);

    git(repository, "update-ref", "refs/remotes/origin/main", "upstream");
    assert.deepEqual(kinds(await picture.check()), []);
  });

  it("asks for a fresh picture when a later PR commit changes a pictured file back to main's version", async () => {
    const incoming = "main heading\n\n\n\nfooter\n";
    const { commit, merge, picture } = mergeFixture({ incoming });

    merge();
    commit(ROW, incoming);

    assert.deepEqual(kinds(await picture.check()), ["stale"]);
  });

  it("keeps a pictured PR edit stale through a later clean merge of the same file", async () => {
    const { commit, merge, picture } = mergeFixture();

    commit(ROW, "heading\n\n\n\nnew PR footer\n");
    merge();

    assert.deepEqual(kinds(await picture.check()), ["stale"]);
  });

  it("checks later edits to a compiled file that main renamed", async () => {
    const { commit, merge, picture } = mergeFixture({ incoming: ROW_ON_MAIN, rename: true });

    merge();
    assert.deepEqual(kinds(await picture.check()), []);

    commit(RENAMED_ROW, "heading\n\n\n\nnew PR footer\n");
    const result = await picture.check();
    assert.deepEqual(kinds(result), ["stale"]);
    assert.match(result.problems[0]?.detail ?? "", /packages\/ui\/src\/renamed-row\.tsx/u);
  });

  it("checks a later PR deletion of a compiled file that main renamed", async () => {
    const { merge, picture, repository } = mergeFixture({ incoming: ROW_ON_MAIN, rename: true });

    merge();
    assert.deepEqual(kinds(await picture.check()), []);

    git(repository, "rm", "-q", RENAMED_ROW);
    git(repository, "commit", "-qm", "drop the renamed row");

    const result = await picture.check();
    assert.deepEqual(kinds(result), ["stale"]);
    assert.match(result.problems[0]?.detail ?? "", /renamed-row\.tsx.*drop the renamed row/u);
  });
});

function write(repository: string, path: string, text: string) {
  mkdirSync(dirname(join(repository, path)), { recursive: true });
  writeFileSync(join(repository, path), text);
}

describe("what a web build compiled", () => {
  it("reads every repository file the server's source maps name, in each form Turbopack writes", async () => {
    const repository = mkdtempSync(join(tmpdir(), "pr-media-inputs-"));
    onTestFinished(() => rmSync(repository, { force: true, recursive: true }));
    git(repository, "init", "-q");
    const tracked = [...COMPILED, "apps/main/src/client.tsx", "packages/ai/src/prices.json"];

    for (const path of [...tracked, "packages/ai/src/unused.ts"]) {
      write(repository, path, "source");
    }

    git(repository, "add", ".");
    const server = "apps/main/.next/server";

    write(
      repository,
      `${server}/app/today/page.js.map`,
      JSON.stringify({ sources: ["../../../../src/app/today/page.tsx"] }),
    );

    const sources = [
      "../../../../../../packages/ui/src/row.tsx",
      "turbopack:///[next]/internal/font/google/geist.module.css",
      `../../../../src/client.tsx/__nextjs-internal-proxy.mjs ${encodeURIComponent('{ server => "[project]/apps/main/src/client.tsx" }')}`,
      "../../../../../../packages/ai/src/prices.json.[json].cjs/turbopack:///packages/ai/src/prices.json",
      "../../../../../../node_modules/.pnpm/react/index.js",
    ];

    write(
      repository,
      `${server}/chunks/ssr/shared.js.map`,
      JSON.stringify({ sections: [{ map: { sources }, offset: { column: 0, line: 0 } }] }),
    );

    const inputs = await readBuildInputs({ app: "main", build: "build-1", repository });

    assert.deepEqual(inputs, { app: "main", build: "build-1", files: tracked.toSorted() });
    assert.equal(await readBuildInputs({ app: "api", build: "build-1", repository }), undefined);
  });
});
