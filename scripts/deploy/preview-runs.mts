import { execFileSync } from "node:child_process";
import { z } from "zod";
import { requiredEnv } from "./config.mts";
import { type Preview, readPreviews, refusePreview } from "./preview-limit.mts";

export const PREVIEW_WORKFLOW = "pr-preview.yml";

export function gh(args: string[]): string {
  return execFileSync("gh", args, { encoding: "utf8" });
}

/** The previews asked for so far, far enough back to settle the limit's 30 days. */
export function listPreviews(): Preview[] {
  const query = `run list --workflow ${PREVIEW_WORKFLOW} --event workflow_dispatch --limit 1000 --json createdAt,displayTitle,number`;

  return readPreviews(
    z
      .array(z.object({ createdAt: z.string(), displayTitle: z.string(), number: z.number() }))
      .parse(JSON.parse(gh(query.split(" ")))),
  );
}

/** pr-preview.yml runs this before it builds anything, so the limit holds however a run was started. */
export function assertPreviewAdmitted(): void {
  // GitHub lists a run once however often it's run again, so the limit would never see the others.
  if (requiredEnv("GITHUB_RUN_ATTEMPT") !== "1") {
    throw new Error("Running this again isn't counted. Ask for another with `pnpm preview`.");
  }

  const previews = listPreviews();
  const asked = previews.find(({ number }) => number === Number(requiredEnv("GITHUB_RUN_NUMBER")));
  const refusal = asked ? refusePreview(asked, previews) : "This run's title names no preview.";

  if (refusal) {
    throw new Error(refusal);
  }
}
