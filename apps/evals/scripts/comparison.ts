import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { importAdjudication } from "@/lib/comparisons/adjudications";
import { type RunView, caseRuns, ownerReads } from "@/lib/comparisons/case-evidence";
import { decide } from "@/lib/comparisons/decision";
import { decisionSchema } from "@/lib/comparisons/decision-schema";
import { canAdjudicate } from "@/lib/comparisons/evidence";
import { hash as hashOutput } from "@/lib/comparisons/identity";
import {
  DIRECTION_LABELS,
  OUTCOME_LABELS,
  familyLabel,
  variantName,
} from "@/lib/comparisons/labels";
import { importVerdicts } from "@/lib/comparisons/packets";
import { formatDecision, readerVotes } from "@/lib/comparisons/report";
import { type Comparison, type SealedPacket, identifier } from "@/lib/comparisons/schemas";
import {
  directory,
  listComparisons,
  loadComparison,
  readBlob,
  writeRecord,
} from "@/lib/comparisons/storage";
import { comparisonTitle, outcomeText } from "@/lib/comparisons/titles";
import { parsePastedResult, toOwnerResponse } from "@/lib/read-page/owner-result";
import { buildReadPages } from "@/lib/read-page/page";
import { pullSavedResults } from "@/lib/saved-results";
import z from "zod";

const usage = `Usage: pnpm --filter evals eval:comparison <command> --task <task> [--id <comparison>] [options]

Reads a sealed comparison and records the owner's part of it. Nothing here calls a model.
eval:compare runs a comparison; this shows what it found.

  list     Every comparison of the task, with its outcome (names models: never show it to the owner before a reveal)
  report   The decision as it stands now, saved to decision.json
  case     One case's runs: output files, failed checks, each reader's verdict and problems, and whether they held
             --case <id> [--run <number>]
  page     Write the blind-read page(s) for the cases the owner hasn't read
             --case <id>   Only these cases (repeatable)
             --out <dir>   Where to write (default: a new folder in the system temp folder)
  import   Record the result the owner pasted back
             --result <file|->   The pasted text, from a file or stdin
  reveal   Print who wrote A and B in each case the owner read, the readers' votes and the outcome
             Waits until no case is unread; --now reveals anyway
  rule     Record the owner's ruling, names shown, on a case the readers left unresolved
             --case <id> --direction incumbent|challenger|tie --reason "<why>"
`;

/** One fixed record per owner read, so two imports of one case can't both land: the second is refused. */
const OWNER_ATTEMPT = "owner";

const { positionals, values: options } = parseArgs({
  allowPositionals: true,
  options: {
    case: { multiple: true, type: "string" },
    direction: { type: "string" },
    help: { type: "boolean" },
    id: { type: "string" },
    now: { type: "boolean" },
    out: { type: "string" },
    reason: { type: "string" },
    result: { type: "string" },
    run: { type: "string" },
    task: { type: "string" },
  },
});

function print(line = "") {
  process.stdout.write(`${line}\n`);
}

async function saveDecision(taskId: string, id: string) {
  const comparison = await loadComparison(taskId, id);
  const decision = decide(comparison);

  await writeRecord(
    path.join(directory(taskId, id), "decision.json"),
    decisionSchema,
    decision,
    true,
  );

  return { comparison, decision };
}

async function pictures(dir: string, packets: SealedPacket[]) {
  const hashes = new Set(
    packets.flatMap((packet) =>
      packet.packet.pairs.flatMap((pair) =>
        [pair.A, pair.B].flatMap((output) =>
          output && typeof output !== "string" ? [output.image] : [],
        ),
      ),
    ),
  );

  const entries = await Promise.all(
    [...hashes].map(async (hash) => {
      const bytes = await readBlob(dir, hash);
      return [hash, `data:image/webp;base64,${bytes.toString("base64")}`] as const;
    }),
  );

  return new Map(entries);
}

/** Unread cases, the ones the readers left unresolved first, limited to `--case` when given. */
function unreadPackets(comparison: Comparison): SealedPacket[] {
  const unresolved = new Set(
    decide(comparison)
      .cases.filter((entry) => entry.result === "unresolved")
      .map((entry) => entry.caseId),
  );

  return ownerReads(comparison)
    .filter((entry) => !entry.read && (!options.case || options.case.includes(entry.caseId)))
    .toSorted(
      (left, right) => Number(unresolved.has(right.caseId)) - Number(unresolved.has(left.caseId)),
    )
    .map((entry) => entry.packet);
}

async function writePages(taskId: string, id: string) {
  const comparison = await loadComparison(taskId, id);
  const packets = unreadPackets(comparison);

  if (packets.length === 0) {
    print("The owner has read every case this comparison asks them to. Nothing to write.");
    return;
  }

  const images = await pictures(directory(taskId, id), packets);
  const pages = buildReadPages({ images, packets, taskId });

  const out = path.resolve(
    options.out ?? path.join(os.tmpdir(), `blind-read-${randomBytes(4).toString("hex")}`),
  );

  await fs.mkdir(out, { recursive: true });

  await Promise.all(
    pages.map(async (page, index) => {
      const png = path.join(out, `page-${index + 1}.png`);

      await Promise.all([
        fs.writeFile(png, page.png),
        fs.writeFile(path.join(out, `page-${index + 1}.html`), page.shell(png)),
        fs.writeFile(path.join(out, `page-${index + 1}-portable.html`), page.portable),
      ]);
    }),
  );

  print(`Wrote ${pages.length} page${pages.length === 1 ? "" : "s"} in ${out}:`);

  for (const [index, page] of pages.entries()) {
    print(
      `  page-${index + 1}.html: ${page.cases} case${page.cases === 1 ? "" : "s"}, ${page.shell(path.join(out, `page-${index + 1}.png`)).length} characters`,
    );
  }

  print();

  print(
    "Show page-N.html in the thread by passing its HTML to T3 Code's html_render: T3 inlines the picture",
  );

  print(
    "next to it, which carries the page. page-N-portable.html is the same page in one file, for any browser.",
  );

  print("Reveal the names only after the owner has sent back every page.");
}

async function readPasted(source: string) {
  if (source !== "-") {
    return fs.readFile(source, "utf8");
  }

  const chunks: Uint8Array[] = [];

  for await (const chunk of process.stdin as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString("utf8");
}

/** The owner's record for a case already exists: written by a concurrent import. */
function isTaken(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "EEXIST";
}

async function importResult(taskId: string, id: string) {
  if (!options.result) {
    throw new Error("Pass the pasted result with --result <file|->.");
  }

  const pasted = parsePastedResult(await readPasted(options.result));
  const comparison = await loadComparison(taskId, id);
  const owner = ownerReads(comparison);

  const planned = pasted.verdicts.map((verdict) => {
    const entry = owner.find((item) => item.packet.id === verdict.packet);

    if (!entry) {
      throw new Error(
        "The pasted result is from another comparison, or its case was ruled on since.",
      );
    }

    return { entry, response: toOwnerResponse({ packet: entry.packet, verdict }) };
  });

  const fresh = planned.filter(({ entry }) => !entry.read);

  for (const { entry } of planned.filter((item) => item.entry.read)) {
    print(`Skipped ${entry.caseId}: the owner already read it.`);
  }

  const saved = await Promise.all(
    fresh.map(({ entry, response }) =>
      importVerdicts({
        attempt: OWNER_ATTEMPT,
        id,
        packetId: entry.packet.id,
        response,
        taskId,
      }).then(
        () => true,
        (error: unknown) => {
          if (!isTaken(error)) {
            throw error;
          }

          print(`Skipped ${entry.caseId}: another import recorded it at the same moment.`);
          return false;
        },
      ),
    ),
  );

  const recorded = saved.filter(Boolean).length;
  const { comparison: updated, decision } = await saveDecision(taskId, id);
  const left = ownerReads(updated).filter((entry) => !entry.read).length;

  print(`Recorded ${recorded} case${recorded === 1 ? "" : "s"}. ${left} left unread.`);
  print(`Outcome now: ${OUTCOME_LABELS[decision.outcome]}. ${decision.reason}`);
}

function sideName(comparison: Comparison, packet: SealedPacket, label: "A" | "B") {
  const first = packet.mapping[0]?.first ?? "challenger";
  const other = first === "incumbent" ? "challenger" : "incumbent";
  const side = label === "A" ? first : other;
  const variant = comparison.manifest.variants[side];
  return `${variant ? variantName(variant) : "nothing"} (${side === "incumbent" ? "current" : "challenger"})`;
}

function ownerChoice({
  comparison,
  overall,
  packet,
}: {
  comparison: Comparison;
  overall: { preference: "A" | "B" | "tie"; reason?: string } | null;
  packet: SealedPacket;
}) {
  if (!overall) {
    return "reviewed it alone";
  }

  const choice =
    overall.preference === "tie"
      ? "about the same"
      : `${overall.preference}, ${sideName(comparison, packet, overall.preference)}`;

  return overall.reason ? `${choice}: "${overall.reason}"` : choice;
}

async function reveal(taskId: string, id: string) {
  const { comparison, decision } = await saveDecision(taskId, id);
  const owner = ownerReads(comparison);
  const unread = owner.filter((entry) => !entry.read).length;

  if (unread > 0 && !options.now) {
    print(
      `${unread} case${unread === 1 ? " is" : "s are"} still unread. Reveal once the owner has sent every page, or pass --now if they're done reading.`,
    );

    return;
  }

  const reads = new Map(owner.filter((entry) => entry.read).map((entry) => [entry.caseId, entry]));
  const revealed = decision.cases.filter((item) => item.adjudication || reads.has(item.caseId));

  for (const item of revealed) {
    const entry = reads.get(item.caseId);
    const verdict = entry?.attempt?.response.verdicts[0];

    print(item.caseId);

    if (entry && verdict) {
      print(
        `  A was ${sideName(comparison, entry.packet, "A")}. B was ${sideName(comparison, entry.packet, "B")}.`,
      );

      print(
        `  Your blind read: ${ownerChoice({ comparison, overall: verdict.overall, packet: entry.packet })}`,
      );

      for (const problem of verdict.observations) {
        print(`  Problem in ${problem.output} (${problem.severity}): ${problem.claim}`);
      }
    }

    if (item.adjudication) {
      print(
        `  Your ruling: ${DIRECTION_LABELS[item.adjudication.direction]}. ${item.adjudication.reason}`,
      );
    }

    print(`  Readers: ${readerVotes(item)} · Case result: ${DIRECTION_LABELS[item.result]}`);

    if (!item.adjudication && canAdjudicate(comparison.manifest, item)) {
      print(
        "The model readers split. You can rule with names shown (eval:comparison rule). Your ruling takes precedence over your blind read.",
      );
    }
  }

  print();
  print(`Outcome: ${OUTCOME_LABELS[decision.outcome]}. ${decision.reason}`);
}

async function rule(taskId: string, id: string) {
  const [caseId] = options.case ?? [];

  if (!caseId || !options.reason) {
    throw new Error("Pass --case, --direction and --reason.");
  }

  await importAdjudication({
    caseId,
    direction: z.enum(["incumbent", "challenger", "tie"]).parse(options.direction),
    id,
    reason: options.reason,
    taskId,
  });

  const { decision } = await saveDecision(taskId, id);
  print(`Ruling recorded. Outcome now: ${OUTCOME_LABELS[decision.outcome]}. ${decision.reason}`);
}

async function list(taskId: string) {
  const ids = await listComparisons(taskId);

  const rows = await Promise.all(
    ids.map(async (id) => {
      const comparison = await loadComparison(taskId, id);
      const decision = decide(comparison);
      return `${comparison.manifest.date.slice(0, 10)}  ${id}  ${comparisonTitle(comparison.manifest)}: ${outcomeText(comparison, decision)}`;
    }),
  );

  print(rows.toSorted().toReversed().join("\n") || "No sealed comparisons for this task.");
}

async function report(taskId: string, id: string) {
  const { comparison, decision } = await saveDecision(taskId, id);
  process.stdout.write(formatDecision(decision, comparison));
}

function outputLine(taskId: string, id: string, output: unknown, slot: { hash: string } | null) {
  if (output === null || !slot) {
    return "no output";
  }

  const folder = path.relative(process.cwd(), path.join(directory(taskId, id), "outputs"));
  const raw = path.join(folder, slot.hash);
  const shown = typeof output === "string" ? hashOutput(output) : slot.hash;

  return shown === slot.hash ? raw : `as read at ${path.join(folder, shown)}\n  Raw output: ${raw}`;
}

function printReads(reads: RunView["reads"]) {
  for (const read of reads) {
    print(
      `### ${familyLabel(read.reader.family)} (${read.reader.model})${read.reverse ? ", reversed" : ""}`,
    );

    print(
      read.overall
        ? `${DIRECTION_LABELS[read.overall.choice]}: ${read.overall.reason ?? ""}`
        : "Read alone",
    );

    for (const { check, observation, side } of read.observations) {
      const finding = check?.checked ? check.finding : "unchecked";

      print(
        `- ${DIRECTION_LABELS[side]}, ${observation.severity}, ${observation.criterion}: ${observation.claim} (${check?.source === "owner" ? "owner finding" : finding})`,
      );

      for (const result of check?.results ?? []) {
        print(`  Checked by ${familyLabel(result.family)}: ${result.finding}. ${result.reason}`);
      }
    }
  }
}

async function showCase(taskId: string, id: string) {
  const [caseId] = options.case ?? [];

  if (!caseId) {
    throw new Error("Pass --case <id>.");
  }

  const comparison = await loadComparison(taskId, id);
  const requested = z.coerce.number().int().positive().optional().parse(options.run);

  const runs = caseRuns(comparison, caseId).filter(
    (entry) => requested === undefined || requested === entry.run,
  );

  for (const run of runs) {
    const slots = comparison.manifest.runsCompared.find(
      (entry) => entry.caseId === caseId && entry.run === run.run,
    );

    print(`## ${caseId}, run ${run.run}`);
    print(`- Current: ${outputLine(taskId, id, run.outputs.incumbent, slots?.incumbent ?? null)}`);

    print(
      `- Challenger: ${outputLine(taskId, id, run.outputs.challenger, slots?.challenger ?? null)}`,
    );

    for (const [side, checks] of Object.entries(run.failedChecks)) {
      for (const check of checks) {
        print(
          `- Failed check on the ${side === "incumbent" ? "current" : "challenger"}: ${check.name}: ${check.problems.join("; ")}`,
        );
      }
    }

    printReads(run.reads);
  }

  if (runs.length === 0) {
    print(`No ${requested ? `run ${requested}` : "runs"} of ${caseId} in this comparison.`);
  }
}

const commands: Record<string, (taskId: string, id: string) => Promise<void>> = {
  case: showCase,
  import: importResult,
  page: writePages,
  report,
  reveal,
  rule,
};

const [name = ""] = positionals;
const command = commands[name];

if (options.help || (!command && name !== "list")) {
  process.stdout.write(usage);
} else {
  const taskId = identifier.parse(options.task);

  if (name === "list") {
    await pullSavedResults(`comparisons/${taskId}`);
    await list(taskId);
  } else {
    const id = identifier.parse(options.id);
    await pullSavedResults(`comparisons/${taskId}/${id}`);
    await command?.(taskId, id);
  }
}
