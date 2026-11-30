import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it } from "vitest";
import { localePath, proofIn } from "./scenarios/configuration.mts";
import { SCENARIOS } from "./scenarios/scenarios.mts";
import { readCatalog } from "./strings.mts";

const repository = resolve(import.meta.dirname, "../..");

function trackedFiles(...patterns: string[]) {
  return execFileSync("git", ["ls-files", "--", ...patterns], { cwd: repository, encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((path) => ({ content: readFileSync(join(repository, path), "utf8"), path }));
}

const WEB_ROOTS = [
  "apps/api",
  "apps/main",
  "apps/playground",
  "packages/learn",
  "packages/player",
  "packages/ui",
];

const PROOF_SOURCE_FILES = new Map([
  [
    "player.code-runner.after-run",
    "packages/testing/src/fixtures/activity-contents/computing-languages.ts",
  ],
  [
    "placement.level-check.match",
    "packages/db/src/prisma/seed/library/stock-market/stock-market-placement-items.ts",
  ],
  ["settings.conditions.end", "packages/core/src/profile/questions/profile-options.ts"],
]);

const FORMATTED_PROOFS = new Map([
  ["Half of day 1", "Half of day {day}"],
  ["Practice 2", "Practice {number, number}"],
]);

function proofInFixture({ id, proof }: { id: string; proof: string }): boolean {
  const path = PROOF_SOURCE_FILES.get(id);

  return path
    ? readFileSync(join(repository, path), "utf8").includes(JSON.stringify(proof))
    : false;
}

describe("scenario proofs match the web source", () => {
  it("uses a catalog message or known fixture text for every English proof", () => {
    const messages = new Set(
      trackedFiles(...WEB_ROOTS.map((root) => `${root}/messages/en.po`)).flatMap(
        ({ content, path }) => readCatalog(path, content).map(({ text }) => text),
      ),
    );

    const missing = SCENARIOS.flatMap(({ firstPaint, id, proof, reach }) => {
      if (
        !reach ||
        firstPaint ||
        reach.some((step) => "fill" in step && step.fill.value === proof) ||
        messages.has(FORMATTED_PROOFS.get(proof) ?? proof) ||
        proofInFixture({ id, proof })
      ) {
        return [];
      }

      return [`${id}: ${JSON.stringify(proof)} has no English catalog entry`];
    });

    assert.deepEqual(missing, []);
  });

  it("uses slot names and description IDs found in web source", () => {
    const source = trackedFiles(
      ...WEB_ROOTS.flatMap((root) => [`${root}/src/*.tsx`, `${root}/src/*.ts`]),
      ":!*test.ts",
      ":!*test.tsx",
    )
      .map(({ content }) => content)
      .join("\n");

    const missing = SCENARIOS.flatMap(({ evidence = [], id, proofWithin = "" }) =>
      [...evidence, proofWithin].flatMap((selector) =>
        [
          ...selector.matchAll(
            /\[(?<attribute>data-slot|aria-describedby)=["']?(?<value>[\w-]+)["']?\]/gu,
          ),
        ].flatMap(({ groups }) => {
          const attribute = groups?.attribute;
          const value = groups?.value ?? "";
          const literal = `["']${RegExp.escape(value)}["']`;
          const pattern = attribute === "data-slot" ? `\\bdata-slot=\\{?${literal}` : literal;
          return new RegExp(pattern, "u").test(source) ? [] : [`${id}: ${attribute}=${value}`];
        }),
      ),
    );

    assert.deepEqual(missing, []);
  });
});

describe("a scenario's configuration: its language and text size", () => {
  it("loads a screen under its language's path, English at the root", () => {
    assert.deepEqual(
      [undefined, "en", "ja"].map((locale) => localePath("/plan", locale)),
      ["/plan", "/plan", "/ja/plan"],
    );
  });

  it("proves a screen in another language by the proof's own translation", () => {
    assert.equal(proofIn("Your path", "ja"), "学習の道のり");
    assert.equal(proofIn("Your path", "en"), "Your path");
    assert.throws(() => proofIn("Words no catalog has", "de"), /no de translation/u);
  });

  it("has a translation for every proof a scenario asks for in another language", () => {
    const asked = SCENARIOS.flatMap((scenario) =>
      scenario.sizes.flatMap(({ locale }) => (locale ? [[scenario.proof, locale]] : [])),
    );

    assert.ok(asked.length > 0);

    for (const [proof = "", locale] of asked) {
      assert.ok(proofIn(proof, locale));
    }
  });
});
