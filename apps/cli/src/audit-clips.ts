import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isJsonObject } from "../../../packages/utils/src/json.ts";
import { CliError, usageError } from "./errors.ts";
import { commandUsage } from "./help.ts";
import { type StaffJobProgress, type StaffJobRequest, followStaffJob } from "./staff-job.ts";

const PATH = "/staff/audit-clips";

export type AuditClipsCommand = {
  kind: "words" | "sentences";
  name: "auditClips";
  out: string;
  voicedBefore: string;
};

export function auditClipsCommand(
  [kind]: string[],
  { out, "voiced-before": voicedBefore }: { out?: string; "voiced-before"?: string },
): AuditClipsCommand {
  if (kind !== "words" && kind !== "sentences") {
    throw usageError(`Choose "words" or "sentences": ${commandUsage("staff audit-clips")}`);
  }

  if (!out || !voicedBefore) {
    throw usageError(commandUsage("staff audit-clips"));
  }

  return { kind, name: "auditClips", out, voicedBefore };
}

function describe({ counts, id, total }: StaffJobProgress) {
  const { clean, failed, flagged, queued = 0, running = 0, skipped } = counts;
  return `Audit ${id}: ${clean} clean, ${flagged} flagged, ${failed} unchecked, ${skipped} skipped, ${queued + running} left of ${total}.`;
}

function isList(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

type Report = { stale: unknown[]; unchecked: unknown[]; unsupported: unknown[] };

export async function runClipAudit({
  command,
  log = (line) => process.stderr.write(`${line}\n`),
  pollMs,
  send,
}: {
  command: AuditClipsCommand;
  log?: (line: string) => void;
  pollMs?: number;
  send: StaffJobRequest;
}) {
  const { kind, out, voicedBefore } = command;
  const body = await send({ body: { cutoff: voicedBefore, kind }, method: "POST", path: PATH });

  const { job, jobPath, status } = await followStaffJob({
    body,
    describe,
    log,
    path: PATH,
    pollMs,
    send,
    unit: "clips",
  });

  const report: Report = { stale: [], unchecked: [], unsupported: [] };
  const proposals = new Map<string, Record<string, unknown>>();

  for (let page = 1; page <= job.proposals; page += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Fetch one bounded export at a time.
    const { proposal, stale, unchecked, unsupported } = await send({
      method: "GET",
      path: `${jobPath}/proposals/${page}`,
    });

    if (
      !isJsonObject(proposal) ||
      !isList(proposal.fixes) ||
      typeof proposal.reason !== "string" ||
      !isList(stale) ||
      !isList(unchecked) ||
      !isList(unsupported)
    ) {
      throw new CliError(`Unexpected response for clip audit export page ${page}.`);
    }

    if (proposal.fixes.length > 0) {
      proposals.set(`audit-proposal-${page}.json`, proposal);
    }

    report.stale.push(...stale);
    report.unchecked.push(...unchecked);
    report.unsupported.push(...unsupported);
  }

  mkdirSync(out, { recursive: true });

  for (const file of readdirSync(out)) {
    if (/^audit-proposal-\d+\.json$/u.test(file) && !proposals.has(file)) {
      rmSync(join(out, file));
    }
  }

  const files = [...proposals].map(([name, proposal]) => {
    const file = join(out, name);
    writeFileSync(file, `${JSON.stringify(proposal, null, 2)}\n`);
    return file;
  });

  const reportFile = join(out, "audit-report.json");
  writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
  return { job: status.job, proposals: files, report: reportFile };
}
