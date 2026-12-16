import { appendFile } from "node:fs/promises";
import { requiredEnv } from "./config.mts";

const API_TIMEOUT_MS = 60_000;

type WorkflowRun = { conclusion: string | null; event: string; head_branch: string };

function isWorkflowRun(value: unknown): value is WorkflowRun {
  return (
    typeof value === "object" &&
    value !== null &&
    "event" in value &&
    typeof value.event === "string" &&
    "head_branch" in value &&
    typeof value.head_branch === "string" &&
    "conclusion" in value &&
    (value.conclusion === null || typeof value.conclusion === "string")
  );
}

async function getCIRuns(sha: string): Promise<WorkflowRun[]> {
  const url = new URL(
    `/repos/${requiredEnv("GITHUB_REPOSITORY")}/actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=100`,
    "https://api.github.com",
  );

  const response = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      authorization: `Bearer ${requiredEnv("GH_TOKEN")}`,
    },
    method: "GET",
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`${url.hostname}${url.pathname}: HTTP ${response.status}`);
  }

  const data: unknown = await response.json();

  if (
    typeof data !== "object" ||
    data === null ||
    !("workflow_runs" in data) ||
    !Array.isArray(data.workflow_runs)
  ) {
    throw new Error("Unexpected GitHub workflow runs response");
  }

  return data.workflow_runs.filter((run) => isWorkflowRun(run));
}

async function requiresChecks(): Promise<boolean> {
  if (!requiredEnv("GITHUB_REF").startsWith("refs/tags/")) {
    return true;
  }

  const runs = await getCIRuns(requiredEnv("GITHUB_SHA"));
  const latestMainRun = runs.find((run) => run.head_branch === "main" && run.event === "push");
  return latestMainRun?.conclusion !== "success";
}

await appendFile(requiredEnv("GITHUB_OUTPUT"), `required=${await requiresChecks()}\n`);
