import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const NAMING_FILES = [".agents/skills/zoonk-design"];

const SOURCE_FILES = ["ts", "tsx", "mts", "js", "css", "swift", "kt"].flatMap((extension) =>
  ["apps", "packages", "scripts"].map((folder) => `${folder}/*.${extension}`),
);

const WORD = /\w+/gu;

const CODE_NAME =
  /`(?<name>[A-Z][A-Za-z\d]*[a-z][A-Za-z\d]*|[a-z][a-z\d]*[A-Z][A-Za-z\d]*|[A-Z][A-Z\d]*(?:_[A-Z\d]+)+)`/gu;

/** The component, function and constant names a guide writes in code spans, outside code blocks. */
function codeNames(markdown: string): string[] {
  const prose = markdown.replaceAll(/^(?:```|~~~)[^]*?^(?:```|~~~)[^\n]*$/gmu, "");

  return [...new Set([...prose.matchAll(CODE_NAME)].map((match) => match.groups?.name ?? ""))];
}

function markdownFiles(root: string): string[] {
  return NAMING_FILES.flatMap((folder) =>
    readdirSync(join(root, folder), { recursive: true })
      .map((entry) => join(folder, String(entry)))
      .filter((file) => file.endsWith(".md")),
  );
}

function sourceFiles(root: string): string[] {
  const listed = execFileSync(
    "git",
    ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...SOURCE_FILES],
    { cwd: root, encoding: "utf8", maxBuffer: Infinity },
  );

  return listed
    .split("\0")
    .filter(Boolean)
    .map((file) => join(root, file))
    .filter((path) => statSync(path, { throwIfNoEntry: false })?.isFile());
}

/** One read of each file, until every name turned up: `git grep` searches the code once per name. */
function namesMissingFromCode({ names, root }: { names: string[]; root: string }): Set<string> {
  const missing = new Set(names);

  for (const path of sourceFiles(root)) {
    if (missing.size === 0) {
      break;
    }

    for (const [word] of readFileSync(path, "utf8").matchAll(WORD)) {
      missing.delete(word);
    }
  }

  return missing;
}

/**
 * A name the design guides give a piece must still name something in the code, so a renamed or
 * removed piece fails here instead of sending the next agent looking for it.
 */
export function instructionNameProblems(root: string): string[] {
  const named = markdownFiles(root).map((file) => ({
    file,
    names: codeNames(readFileSync(join(root, file), "utf8")),
  }));

  const missing = namesMissingFromCode({ names: named.flatMap(({ names }) => names), root });

  return named.flatMap(({ file, names }) =>
    names
      .filter((name) => missing.has(name))
      .map(
        (name) =>
          `${file}: \`${name}\` names nothing in the code (rename it to the piece's current name, or drop it)`,
      ),
  );
}
