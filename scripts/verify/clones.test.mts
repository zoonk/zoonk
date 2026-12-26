import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { auditClones } from "./clones.mts";
import { type ChangedFile } from "./diff-audit.mts";

const NOTICE = [
  "export function SignInAgain() {",
  "  const t = useTranslations();",
  "  return (",
  '    <div className="flex flex-col items-start gap-2" role="alert">',
  '      <p className="text-sm">{t("For your safety, sign in again.")}</p>',
  "      <CurrentPageLoginLink",
  '        className={buttonVariants({ size: "sm", variant: "outline" })}',
  '        icon={<LogInIcon aria-hidden="true" />}',
  "      >",
  '        {t("Sign in again")}',
  "      </CurrentPageLoginLink>",
  "    </div>",
  "  );",
  "}",
].join("\n");

const SHORT_LINES = 4;
const LAST_LINE = 15;
const SHORT_COPY = 7;
const LONGER_COPY = 9;

const IMPORTS = Array.from(
  { length: 12 },
  (_, index) => `import { piece${index}, other${index} } from "@zoonk/ui/piece-${index}";`,
).join("\n");

function firstLines(count: number): string {
  return NOTICE.split("\n").slice(0, count).join("\n");
}

function added(path: string, source: string, lines?: number[]): ChangedFile {
  return {
    added: (lines ?? source.split("\n").map((_, index) => index + 1)).map((line) => ({
      line,
      text: source.split("\n")[line - 1] ?? "",
    })),
    created: lines === undefined,
    path,
    removed: [],
  };
}

function audit(
  files: ChangedFile[],
  sources: Record<string, string>,
  base: Record<string, string> = {},
) {
  return auditClones(files, Object.keys(sources), {
    before: new Map(Object.entries(base)),
    read: (path) => sources[path] ?? "",
  });
}

describe("finding near-duplicate code", () => {
  it("lists the existing copy of an added block, whatever its spacing and comments", () => {
    const sources = {
      "apps/main/src/profile/delete-account.tsx": NOTICE,
      "apps/main/src/profile/passkeys.tsx": `// The passkey list.\n${NOTICE.replaceAll("  ", "    ")}`,
    };

    const flags = audit(
      [added("apps/main/src/profile/passkeys.tsx", sources["apps/main/src/profile/passkeys.tsx"])],
      sources,
    );

    assert.equal(flags.length, 1);
    assert.equal(flags[0]?.path, "apps/main/src/profile/passkeys.tsx");
    assert.match(flags[0]?.rule.question ?? "", /delete-account\.tsx:1-14/u);
  });

  it("reports two added copies of each other once, so parallel work is caught when combined", () => {
    const sources = {
      "packages/learn/src/memory/memory-row.tsx": NOTICE,
      "packages/player/src/mind-maps/menu.tsx": NOTICE,
    };

    const flags = audit(
      Object.entries(sources).map(([path, source]) => added(path, source)),
      sources,
    );

    assert.equal(flags.length, 1);
  });

  it.each([
    ["with its reason", "// copied-on-purpose: Next splits only an import written in the app.", 0],
    ["with no reason", "// copied-on-purpose:", 1],
  ])("reads a copy's comment %s", (_, comment, found) => {
    const sources = {
      "apps/main/src/a.test.tsx": NOTICE,
      "apps/main/src/b.test.tsx": `${comment}\n${NOTICE}`,
    };

    assert.equal(audit([added("apps/main/src/a.test.tsx", NOTICE)], sources).length, found);
  });

  it.each([
    ["two lines", "// copied-on-purpose: Next splits only an import\n// written in the app."],
    ["a block", "/**\n * The app's own.\n * copied-on-purpose: Next splits only its import.\n */"],
  ])("reads a reason written as %s", (_, comment) => {
    const sources = {
      "apps/main/src/a.test.tsx": NOTICE,
      "apps/main/src/b.test.tsx": `${comment}\n${NOTICE}`,
    };

    assert.deepEqual(audit([added("apps/main/src/a.test.tsx", NOTICE)], sources), []);
  });

  it("leaves alone an old copy whose file is renamed or split", () => {
    const base = { "apps/main/src/old.tsx": NOTICE };
    const sources = { "apps/main/src/kept.tsx": NOTICE, "apps/main/src/new.tsx": NOTICE };

    assert.deepEqual(audit([added("apps/main/src/new.tsx", NOTICE)], sources, base), []);
  });

  it("counts a new copy beside files that already share code or only lose lines", () => {
    const shared = NOTICE.replaceAll("Sign in again", "Log in").replaceAll("Icon", "Mark");
    const path = "apps/main/src/a.tsx";
    const other = "apps/main/src/b.tsx";
    const source = `${shared}\n${NOTICE}`;
    const { length } = shared.split("\n");
    const lines = NOTICE.split("\n").map((_, index) => length + index + 1);

    const files = [
      added(path, source, lines),
      { added: [], created: false, path: other, removed: ["export const gone = 1;"] },
    ];

    const flags = audit(
      files,
      { [other]: source, [path]: source },
      { [other]: `${source}\nexport const gone = 1;`, [path]: shared },
    );

    assert.equal(flags.length, 1);
  });

  it.each([
    ["whole copies", NOTICE, NOTICE.replaceAll("Sign in again", "Log in")],
    ["copies that were too short to report", firstLines(SHORT_COPY), firstLines(LONGER_COPY)],
  ])("leaves alone two old places the change rewrote alike: %s", (_, old, rewritten) => {
    const base = { "apps/main/src/a.tsx": old, "apps/main/src/b.tsx": old };
    const sources = { "apps/main/src/a.tsx": rewritten, "apps/main/src/b.tsx": rewritten };
    const files = Object.entries(sources).map(([path, source]) => added(path, source));

    assert.deepEqual(audit(files, sources, base), []);
    assert.equal(audit(files, sources).length, 1);
  });

  it("ignores blocks the change didn't touch, short repeats, imports and scaffolding", () => {
    const short = firstLines(SHORT_LINES);

    const sources = {
      "apps/main/src/a.tsx": `${IMPORTS}\n${short}\nexport const a = 1;`,
      "apps/main/src/b.tsx": `${IMPORTS}\n${short}\nexport const b = 2;`,
      "apps/main/src/c.tsx": `${NOTICE}\nexport const c = 3;`,
      "apps/main/src/d.tsx": NOTICE,
      "packages/ai/src/tasks/one/one.ts": NOTICE,
      "packages/ai/src/tasks/two/two.ts": NOTICE,
    };

    assert.deepEqual(
      audit(
        [
          added("apps/main/src/a.tsx", sources["apps/main/src/a.tsx"]),
          added("apps/main/src/c.tsx", sources["apps/main/src/c.tsx"], [LAST_LINE]),
          added("packages/ai/src/tasks/two/two.ts", NOTICE),
        ],
        sources,
      ),
      [],
    );
  });
});
