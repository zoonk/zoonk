import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { skillFolderHash, thirdPartySkillProblems } from "./third-party-skills.mts";

const roots: string[] = [];

const SKILL = ".agents/skills/upstream-skill";

function folder(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), "third-party-skills-"));

  roots.push(root);

  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  }

  return root;
}

function repository({
  attributes = `${SKILL}/** -whitespace linguist-generated=true\n`,
  computedHash,
  files,
  ignored = [SKILL],
}: {
  attributes?: string;
  computedHash: string;
  files: Record<string, string>;
  ignored?: string[];
}): string {
  return folder({
    ...files,
    ".gitattributes": attributes,
    ".oxfmtrc.json": JSON.stringify({ ignorePatterns: ignored }),
    "skills-lock.json": JSON.stringify({
      skills: {
        "upstream-skill": {
          commit: "0123456789abcdef",
          computedHash,
          skillPath: "skills/upstream-skill/SKILL.md",
          source: "someone/skills",
          sourceType: "github",
        },
      },
      version: 2,
    }),
  });
}

const UPSTREAM = {
  [`${SKILL}/SKILL.md`]: "---\nname: upstream-skill\n---\n\nUse *this* when it's 'needed'.\n",
  [`${SKILL}/references/more.md`]: "More.\n",
};

const UPSTREAM_HASH = skillFolderHash(join(folder(UPSTREAM), SKILL));

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { force: true, recursive: true });
  }
});

test("hashes a skill's folder as the skills CLI does: metadata, git folders and CRLF don't count", () => {
  const same = folder({
    [`${SKILL}/.git/HEAD`]: "ref: refs/heads/main\n",
    [`${SKILL}/SKILL.md`]: UPSTREAM[`${SKILL}/SKILL.md`].replaceAll("\n", "\r\n"),
    [`${SKILL}/metadata.json`]: "{}",
    [`${SKILL}/references/more.md`]: "More.\n",
  });

  expect(skillFolderHash(join(same, SKILL))).toBe(UPSTREAM_HASH);
});

test("passes a third-party skill that's what upstream ships and that the formatter skips", () => {
  expect(
    thirdPartySkillProblems(repository({ computedHash: UPSTREAM_HASH, files: UPSTREAM })),
  ).toStrictEqual([]);
});

test("fails a third-party skill the formatter rewrote, with how to restore it", () => {
  const formatted = {
    ...UPSTREAM,
    [`${SKILL}/SKILL.md`]: '---\nname: upstream-skill\n---\n\nUse _this_ when it\'s "needed".\n',
  };

  const [problem] = thirdPartySkillProblems(
    repository({ computedHash: UPSTREAM_HASH, files: formatted }),
  );

  expect(problem).toContain(`${SKILL} isn't what someone/skills@0123456789 ships`);
  expect(problem).toContain("pnpm dlx skills experimental_install");
});

test("fails a third-party skill with a file added by hand", () => {
  const added = { ...UPSTREAM, [`${SKILL}/references/zoonk.md`]: "Our own rule.\n" };

  expect(
    thirdPartySkillProblems(repository({ computedHash: UPSTREAM_HASH, files: added })),
  ).toHaveLength(1);
});

test("fails a third-party skill the formatter doesn't skip", () => {
  const problems = thirdPartySkillProblems(
    repository({ computedHash: UPSTREAM_HASH, files: UPSTREAM, ignored: [] }),
  );

  expect(problems).toStrictEqual([
    expect.stringContaining(`add "${SKILL}" to ignorePatterns in .oxfmtrc.json`),
  ]);
});

test("fails a third-party skill git's whitespace check doesn't skip", () => {
  const problems = thirdPartySkillProblems(
    repository({ attributes: "", computedHash: UPSTREAM_HASH, files: UPSTREAM }),
  );

  expect(problems).toStrictEqual([
    expect.stringContaining(
      `add "${SKILL}/** -whitespace linguist-generated=true" to .gitattributes`,
    ),
  ]);
});

test("fails a skill the lock lists that isn't installed", () => {
  const problems = thirdPartySkillProblems(repository({ computedHash: UPSTREAM_HASH, files: {} }));

  expect(problems).toStrictEqual([expect.stringContaining(`${SKILL} is missing`)]);
});
