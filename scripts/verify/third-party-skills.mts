import { createHash } from "node:crypto";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { z } from "zod";

const lockSchema = z.object({
  skills: z
    .record(
      z.string(),
      z.object({
        commit: z.string().optional(),
        computedHash: z.string().default(""),
        source: z.string().default("another repository"),
      }),
    )
    .default({}),
});

const formatterSchema = z.object({ ignorePatterns: z.array(z.string()).default([]) });

const EXCLUDED_FILES = new Set(["metadata.json"]);
const SKILL_ATTRIBUTES = "-whitespace linguist-generated=true";
const EXCLUDED_DIRECTORIES = new Set([".git", "__pycache__", "__pypackages__"]);

type SkillFile = { content: Buffer; path: string };

export function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

function readLock(root: string): z.infer<typeof lockSchema>["skills"] {
  const lock = join(root, "skills-lock.json");

  return isFile(lock) ? lockSchema.parse(JSON.parse(readFileSync(lock, "utf8"))).skills : {};
}

export function installedSkills(root: string): Set<string> {
  return new Set(Object.keys(readLock(root)));
}

function isWithin(root: string, path: string): boolean {
  return path === root || path.startsWith(root + sep);
}

function collectFiles({ dir, prefix, root }: { dir: string; prefix: string; root: string }) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry): SkillFile[] => {
    const full = join(dir, entry.name);
    const target = entry.isSymbolicLink() ? realpathSync(full) : full;

    if (entry.isSymbolicLink() && !isWithin(root, target)) {
      return [];
    }

    if (statSync(target).isDirectory()) {
      return EXCLUDED_DIRECTORIES.has(entry.name)
        ? []
        : collectFiles({ dir: full, prefix: `${prefix}${entry.name}/`, root });
    }

    return EXCLUDED_FILES.has(entry.name)
      ? []
      : [{ content: readFileSync(target), path: `${prefix}${entry.name}` }];
  });
}

function withLfLineEndings(content: Buffer): Buffer {
  if (content.includes(0) || !content.includes("\r\n")) {
    return content;
  }

  return Buffer.from(content.toString("latin1").replaceAll("\r\n", "\n"), "latin1");
}

/** The `computedHash` the skills CLI (`skills`, lock version 2) writes for an installed skill's folder. */
export function skillFolderHash(dir: string): string {
  const files = collectFiles({ dir, prefix: "", root: realpathSync(dir) }).toSorted((a, b) =>
    Buffer.compare(Buffer.from(a.path), Buffer.from(b.path)),
  );

  const hash = createHash("sha256");

  for (const file of files) {
    const content = withLfLineEndings(file.content);
    hash.update(file.path);
    hash.update("\0");
    hash.update(String(content.length));
    hash.update("\0");
    hash.update(content);
  }

  return hash.digest("hex");
}

function formatterIgnores(root: string): Set<string> {
  const config = join(root, ".oxfmtrc.json");

  return new Set(
    isFile(config)
      ? formatterSchema.parse(JSON.parse(readFileSync(config, "utf8"))).ignorePatterns
      : [],
  );
}

function attributeLines(root: string): Set<string> {
  const attributes = join(root, ".gitattributes");

  return new Set(isFile(attributes) ? readFileSync(attributes, "utf8").split("\n") : []);
}

function skillProblems({
  attributes,
  entry,
  ignores,
  name,
  root,
}: {
  attributes: Set<string>;
  entry: z.infer<typeof lockSchema>["skills"][string];
  ignores: Set<string>;
  name: string;
  root: string;
}): string[] {
  const folder = `.agents/skills/${name}`;
  const version = entry.commit ? `${entry.source}@${entry.commit.slice(0, 10)}` : entry.source;
  const restore = `restore it with \`pnpm dlx skills experimental_install\`, and put Zoonk's guidance in our own skill or guide instead. A newer version comes only from \`pnpm dlx skills update ${name} -p -y\`, which rewrites skills-lock.json.`;

  if (!isFile(join(root, folder, "SKILL.md"))) {
    return [`${folder} is missing though skills-lock.json lists it: ${restore}`];
  }

  return [
    !ignores.has(folder) &&
      `${folder} comes from ${entry.source}, so the formatter must leave it as upstream ships it: add "${folder}" to ignorePatterns in .oxfmtrc.json.`,
    !attributes.has(`${folder}/** ${SKILL_ATTRIBUTES}`) &&
      `${folder} comes from ${entry.source}, so \`git diff --check\` must accept upstream's whitespace and diffs collapse it as installed code: add "${folder}/** ${SKILL_ATTRIBUTES}" to .gitattributes.`,
    skillFolderHash(join(root, folder)) !== entry.computedHash &&
      `${folder} isn't what ${version} ships (its hash differs from skills-lock.json's computedHash): ${restore}`,
  ].filter((problem) => typeof problem === "string");
}

/**
 * Third-party skills stay byte for byte what upstream ships at the version `skills-lock.json` pins,
 * so the next skills update can't erase anything Zoonk relies on, and neither the formatter nor git's
 * whitespace check asks to change them.
 */
export function thirdPartySkillProblems(root: string): string[] {
  const attributes = attributeLines(root);
  const ignores = formatterIgnores(root);

  return Object.entries(readLock(root)).flatMap(([name, entry]) =>
    skillProblems({ attributes, entry, ignores, name, root }),
  );
}
