import { DESIGN_RULES } from "./rules/design.mts";
import { ENGINEERING_RULES } from "./rules/engineering.mts";
import { SECURITY_RULES } from "./rules/security.mts";
import { type Role, type Rule, TEST_FILE } from "./rules/shared.mts";

const RULES = [...SECURITY_RULES, ...ENGINEERING_RULES, ...DESIGN_RULES];

export type ChangedFile = {
  added: { line: number; text: string }[];
  created: boolean;
  path: string;
  removed: string[];
};

export type Flag = { lines: number[]; path: string; rule: Rule; sample: string };

export function ruleId(name: string): string {
  return name
    .toLowerCase()
    .replaceAll(/[^a-z\d]+/gu, "-")
    .replaceAll(/^-|-$/gu, "");
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(?<start>\d+)(?:,\d+)? @@/u;
const SAMPLE_LENGTH = 100;

export function parseDiff(diff: string): ChangedFile[] {
  const files: ChangedFile[] = [];
  const position = { inHunk: false, line: 0 };

  for (const text of diff.split("\n")) {
    const current = files.at(-1);
    const hunk = HUNK.exec(text);

    if (text.startsWith("diff --git ")) {
      files.push({ added: [], created: false, path: "", removed: [] });
      position.inHunk = false;
    } else if (hunk) {
      position.inHunk = true;
      position.line = Number(hunk.groups?.start ?? 0);
    } else if (current && position.inHunk && text.startsWith("+")) {
      current.added.push({ line: position.line, text: text.slice(1) });
      position.line += 1;
    } else if (current && position.inHunk && text.startsWith("-")) {
      current.removed.push(text.slice(1));
    } else if (current && text.startsWith("new file mode")) {
      current.created = true;
    } else if (current && text.startsWith("+++ ")) {
      current.path = text.replace(/^\+\+\+ (?:b\/)?/u, "");
    }
  }

  return files.filter((file) => file.path && file.path !== "/dev/null");
}

function applies(rule: Rule, file: ChangedFile, isClient: boolean): boolean {
  const side = isClient ? "client" : "server";
  return (!rule.files || rule.files.test(file.path)) && (!rule.side || rule.side === side);
}

export function auditDiff(files: ChangedFile[], isClient: (path: string) => boolean): Flag[] {
  const rules = RULES.filter((rule) => !files.some((file) => rule.unless?.test(file.path)));

  return files.flatMap((file) => {
    const client = isClient(file.path);

    return rules.flatMap((rule): Flag[] => {
      const createdHit = file.created && rule.created?.test(file.path);

      const lines =
        rule.line && applies(rule, file, client)
          ? file.added.filter((added) => rule.line?.test(added.text))
          : [];

      if (lines.length === 0 && !createdHit) {
        return [];
      }

      return [
        {
          lines: lines.map((added) => added.line),
          path: file.path,
          rule,
          sample: (lines[0]?.text ?? "").trim().slice(0, SAMPLE_LENGTH),
        },
      ];
    });
  });
}

const CODE_FILE = /\.(?:[cm]?[jt]sx?|swift|kts?)$/u;
const NOT_WRITTEN_BY_HAND = /(?:^|\/)(?:generated|fixtures)\//u;
const TEST_WEIGHT_FLOOR = 150;

function writtenLines(file: ChangedFile): number {
  return file.added.filter((added) => added.text.trim()).length;
}

export const TEST_WEIGHT_TRAILER = "Test-Weight";

/** Blocks a whole branch, not one commit, which may hold only tests, until a commit says why. */
export function auditTestWeight(
  files: ChangedFile[],
  { isBranch, reason }: { isBranch: boolean; reason: string },
): Flag[] {
  const code = files.filter(
    (file) => CODE_FILE.test(file.path) && !NOT_WRITTEN_BY_HAND.test(file.path),
  );

  const tests = code.filter((file) => TEST_FILE.test(file.path));
  const testLines = tests.reduce((sum, file) => sum + writtenLines(file), 0);

  const sourceLines = code
    .filter((file) => !TEST_FILE.test(file.path))
    .reduce((sum, file) => sum + writtenLines(file), 0);

  const largest = tests.toSorted((a, b) => writtenLines(b) - writtenLines(a))[0];

  if (reason || !largest || testLines < TEST_WEIGHT_FLOOR || testLines * 2 <= sourceLines) {
    return [];
  }

  return [
    {
      lines: [largest.added[0]?.line ?? 1],
      path: largest.path,
      rule: {
        blocks: isBranch,
        name: "Tests for more than half the change",
        question: `${testLines} new test lines for ${sourceLines} of source. Keep the test for the break that would hurt a learner most, and another only for a different break that would by itself lose their money, access, answers or privacy (\`.agents/skills/zoonk-testing/SKILL.md\`). Cut the rest. When every one left is owed, say why once, in a \`${TEST_WEIGHT_TRAILER}: <why>\` trailer on a commit.`,
        role: "engineering",
      },
      sample: "",
    },
  ];
}

const ROLES: { role: Role; title: string }[] = [
  { role: "security", title: "Security researcher" },
  { role: "engineering", title: "Principal engineer" },
  { role: "design", title: "Designer" },
];

export function renderAudit(flags: Flag[]): string[] {
  return ROLES.flatMap(({ role, title }) => {
    const mine = flags
      .filter((flag) => flag.rule.role === role)
      .toSorted((a, b) => Number(Boolean(b.rule.blocks)) - Number(Boolean(a.rule.blocks)));

    if (mine.length === 0) {
      return [];
    }

    return [
      `## ${title}`,
      "",
      ...mine.map((flag) => {
        const where =
          flag.lines.length > 0 ? `${flag.path}:${flag.lines.join(", ")}` : `${flag.path} (new)`;

        const sample = flag.sample ? ` \`${flag.sample}\`` : "";
        const must = flag.rule.blocks ? "**must fix** " : "";
        return `- [ ] ${must}**${flag.rule.name}**: ${where}${sample}\n  ${flag.rule.question}`;
      }),
      "",
    ];
  });
}
