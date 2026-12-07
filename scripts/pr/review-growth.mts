import { readFileSync } from "node:fs";
import { basename, join, matchesGlob } from "node:path";
import { z } from "zod";

/** Lines the branch's own commits changed after the PR was marked ready, and what the branch changes now. */
export type ReviewGrowth = { afterReady: number; branch: number };

type FileChange = { changes: number; filename: string };

const fileSchema = z.object({ changes: z.number(), filename: z.string() });

const commitSchema = z.object({ committedDate: z.string(), merge: z.boolean(), oid: z.string() });

/** The patterns `.gitattributes` marks `linguist-generated`, so regenerated outputs don't count as review fixes. */
export function generatedPatterns(gitattributes: string): string[] {
  return gitattributes
    .split("\n")
    .map((line) => line.trim().split(/\s+/u))
    .filter(
      ([pattern, ...attributes]) =>
        pattern && !pattern.startsWith("#") && attributes.includes("linguist-generated=true"),
    )
    .map(([pattern]) => pattern ?? "");
}

export function isGenerated(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    pattern.includes("/") ? matchesGlob(path, pattern) : matchesGlob(basename(path), pattern),
  );
}

export function changedLines(files: FileChange[], patterns: string[]): number {
  return files
    .filter((file) => !isGenerated(file.filename, patterns))
    .reduce((total, file) => total + file.changes, 0);
}

/** Merge commits bring the base branch in, so only the branch's own commits after `readyAt` count. */
export function commitsAfter(commits: z.infer<typeof commitSchema>[], readyAt: string): string[] {
  return commits
    .filter((commit) => !commit.merge && Date.parse(commit.committedDate) > Date.parse(readyAt))
    .map((commit) => commit.oid);
}

function parseLines<T>(output: string, schema: z.ZodType<T>): T[] {
  return output
    .split("\n")
    .filter(Boolean)
    .map((line): T => schema.parse(JSON.parse(line)));
}

const FILE_JQ = ".files[] | {filename, changes}";

/** A PR that was never a draft was ready when it was opened, so `readyAt` is then its creation. */
export async function readReviewGrowth(input: {
  gh: (args: string[]) => Promise<string>;
  number: number;
  readyAt: string;
  repository: string;
}): Promise<ReviewGrowth> {
  const { gh, number, repository } = input;
  const [owner, name] = repository.split("/");

  const [commitsOutput, branchOutput] = await Promise.all([
    gh([
      "api",
      "graphql",
      "-F",
      `number=${number}`,
      "-F",
      `owner=${owner}`,
      "-F",
      `name=${name}`,
      "-f",
      "query=query($owner: String!, $name: String!, $number: Int!, $endCursor: String) { repository(owner: $owner, name: $name) { pullRequest(number: $number) { commits(first: 100, after: $endCursor) { nodes { commit { oid committedDate parents { totalCount } } } pageInfo { hasNextPage endCursor } } } } }",
      "--paginate",
      "--jq",
      ".data.repository.pullRequest.commits.nodes[].commit | {oid, committedDate, merge: (.parents.totalCount > 1)}",
    ]),
    gh([
      "api",
      `repos/${repository}/pulls/${number}/files`,
      "--paginate",
      "--jq",
      ".[] | {filename, changes}",
    ]),
  ]);

  const after = commitsAfter(parseLines(commitsOutput, commitSchema), input.readyAt);

  const afterOutputs = await Promise.all(
    after.map((oid) =>
      gh(["api", `repos/${repository}/commits/${oid}`, "--paginate", "--jq", FILE_JQ]),
    ),
  );

  const patterns = generatedPatterns(
    readFileSync(join(import.meta.dirname, "../../.gitattributes"), "utf8"),
  );

  const files = (output: string) => parseLines(output, fileSchema);

  return {
    afterReady: afterOutputs.reduce(
      (total, output) => total + changedLines(files(output), patterns),
      0,
    ),
    branch: changedLines(files(branchOutput), patterns),
  };
}
