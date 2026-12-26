import { z } from "zod";
import { finishAll, github } from "./api.mts";
import { removePreviewAliases } from "./deployment.mts";
import { type NeonBranch, listBranches, neon } from "./neon.mts";

const BRANCH_PREFIX = "preview/pr-";

async function isClosed(prNumber: string): Promise<boolean> {
  const pr = z.object({ state: z.string() }).parse(await github(`pulls/${prNumber}`));
  return pr.state === "closed";
}

async function cleanUp(branch: NeonBranch): Promise<void> {
  const prNumber = branch.name.slice(BRANCH_PREFIX.length);

  if (!(await isClosed(prNumber))) {
    return;
  }

  // The branch is how the next run finds a preview, so it goes only once the addresses are gone.
  await removePreviewAliases(prNumber);
  await neon({ method: "DELETE", path: `/branches/${branch.id}` });
  process.stdout.write(`Removed the preview of closed PR ${prNumber}\n`);
}

const branches = await listBranches(BRANCH_PREFIX);

await finishAll({
  failure: "preview(s) couldn't be removed",
  tasks: branches
    .filter((branch) => /^preview\/pr-\d+$/u.test(branch.name))
    .map((branch) => cleanUp(branch)),
});
