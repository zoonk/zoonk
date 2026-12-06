import { setTimeout as sleep } from "node:timers/promises";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { CliError, usageError } from "./errors.ts";
import { STAFF_JOB_POLL_MS, type StaffJobRequest } from "./staff-job.ts";

const REPAIR_PATH = "/staff/exam-name-repair";

export type ExamNameRepairCommand = {
  name: "examNameRepair";
  body: { after?: string; apply: boolean; examBlueprintId?: string; goalId?: string };
};

export function examNameRepairCommand(
  _args: string[],
  {
    after,
    apply,
    "dry-run": dryRun,
    exam,
    goal,
  }: { after?: string; apply?: boolean; "dry-run"?: boolean; exam?: string; goal?: string },
): ExamNameRepairCommand {
  if ((goal !== undefined && (exam !== undefined || after !== undefined)) || (apply && dryRun)) {
    throw usageError(
      "Choose one of --goal and --exam, and one of --dry-run and --apply. --after resumes an exam or all goals.",
    );
  }

  return {
    body: { after, apply: apply === true, examBlueprintId: exam, goalId: goal },
    name: "examNameRepair",
  };
}

async function followWording(runId: string, send: StaffJobRequest) {
  const path = `${REPAIR_PATH}?runId=${encodeURIComponent(runId)}`;

  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- Each poll observes the same durable run.
    const { status } = await send({ method: "GET", path });

    if (status === "completed") {
      return;
    }

    if (status !== "pending" && status !== "running") {
      throw new CliError(
        `Exam wording run ${runId} ended with status ${String(status)}. Run the command again to resume.`,
      );
    }

    // oxlint-disable-next-line no-await-in-loop -- Wait between polls of the same run.
    await sleep(STAFF_JOB_POLL_MS);
  }
}

async function requestRepair(body: ExamNameRepairCommand["body"], send: StaffJobRequest) {
  const request = { body, method: "POST", path: REPAIR_PATH } as const;
  const response = await send(request);

  if (typeof response.runId !== "string") {
    return response;
  }

  process.stderr.write(`Waiting for exam wording run ${response.runId}.\n`);
  await followWording(response.runId, send);
  const applied = await send(request);

  if (typeof applied.runId === "string") {
    throw new CliError(
      `The exam still needs wording. Run the command again to resume run ${applied.runId}.`,
    );
  }

  return applied;
}

export async function runExamNameRepair({
  command,
  send,
}: {
  command: ExamNameRepairCommand;
  send: StaffJobRequest;
}) {
  const reports = [];
  let after = command.body.after;

  for (;;) {
    // oxlint-disable-next-line no-await-in-loop -- Each target supplies the cursor for the next.
    const { next, report } = await requestRepair({ ...command.body, after }, send);

    if (isJsonObject(report)) {
      reports.push(report);
    }

    if (next === null) {
      return { reports };
    }

    if (typeof next !== "string" || next === after) {
      throw new CliError("The API returned an invalid exam repair cursor.");
    }

    after = next;
  }
}
