import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
    ["a style", "packages/ui/src/styles/theme.css", "changed"],
    ["the lockfile", "pnpm-lock.yaml", "changed"],
    ["a new layout", "apps/main/src/app/layout.tsx", "changed"],
    ["the client instrumentation", "apps/main/src/instrumentation-client.ts", "changed"],
    ["a new route handler", "apps/main/src/app/feed/route.ts", "changed"],
    ["a new social image", "apps/main/src/app/opengraph-image.tsx", "changed"],
    ["a new MDX page", "apps/main/src/app/notes/page.mdx", "changed"],
    ["the MDX components", "apps/main/src/mdx-components.tsx", "changed"],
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

  it("compares content, so a change undone since doesn't count", async () => {
    const { commit, picture } = compiledFixture();

    commit("apps/main/messages/en.po", CATALOG.replace('msgstr "Today"', 'msgstr "Now"'));
    commit("apps/main/messages/en.po", CATALOG);
    const result = await picture.check();

    assert.deepEqual(result.problems, []);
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
