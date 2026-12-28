import { isNewerModel, releasedOn } from "../newer-model";
import { uncheckedAnswerKeys } from "./evidence";
import {
  DIRECTION_LABELS,
  type Side,
  familyLabel,
  languageName,
  preferenceLeanLabel,
  variantName,
} from "./labels";
import { type Comparison } from "./schemas";
import { type FlawRow, type SideSummary, type Summary } from "./summary";
import { plural } from "./words";

/** The owner's rule, printed under every table: the table has the facts, a person makes the call. */
const RULE = `**The rule:** take the newer way when it's about as good. A maker's newer model, or a new prompt or setting, replaces the current one when they tie and when it's slightly worse; only a loss that's more than slight keeps the current one. Between makers, a tie goes to the cheaper model, then the faster. What counts as slight, and what can't be traded, is in apps/evals/AGENTS.md ("Choosing a model").`;

type Case = Summary["cases"][number];
type Row = [label: string, incumbent: string, challenger: string];

export function readerVotes(item: Case) {
  const owner = item.adjudication?.direction ?? item.owner;

  return (
    Object.entries(item.votes)
      .map(([family, vote]) => {
        const agreement =
          owner && owner !== "split" && vote !== "split"
            ? ` (${vote === owner ? "agrees" : "disagrees"} with your ${item.adjudication ? "ruling" : "blind read"})`
            : "";

        return `${familyLabel(family)} ${DIRECTION_LABELS[vote]}${agreement}`;
      })
      .join(", ") || "none yet"
  );
}

function formatChange(from: number | null | undefined, to: number | null | undefined): string {
  if (!from || to === null || to === undefined) {
    return "";
  }

  const share = Math.round(((to - from) / from) * 100);

  if (share === 0) {
    return " (same)";
  }

  return ` (${Math.abs(share)}% ${share < 0 ? "less" : "more"})`;
}

function formatCost(side: SideSummary | null): string {
  if (!side) {
    return "—";
  }

  const cost = side.costPer1000?.toFixed(2) ?? "unknown";
  return side.pricedOnSeat ? `${cost} at seat, which runs high` : cost;
}

function formatWait(side: SideSummary | null): string {
  if (!side) {
    return "—";
  }

  if (!side.latency) {
    return "unknown";
  }

  const { measuredAt, p50, p95 } = side.latency;
  const wait = `${p50.toFixed(2)} / ${p95.toFixed(2)}`;
  return measuredAt ? `${wait} at ${measuredAt}, not the learner's wait` : wait;
}

function formatOutputs(side: SideSummary | null): string {
  if (!side) {
    return "—";
  }

  const failures = side.failures.map(({ count, reason }) => `${count} ${reason}`).join(", ");
  return `${side.outputs} / ${side.attempted}${failures ? ` (${failures})` : ""}`;
}

function releaseRow({ manifest: { variants } }: Comparison): Row {
  const cell = (side: Side) => {
    const model = variants[side]?.model;
    const rival = variants[side === "incumbent" ? "challenger" : "incumbent"]?.model;

    return model
      ? `${releasedOn(model) ?? "unknown"}${rival && isNewerModel(model, rival) ? " (the maker's newer model)" : ""}`
      : "—";
  };

  return ["Released", cell("incumbent"), cell("challenger")];
}

function preferenceRows({ cases, sides }: Summary): Row[] {
  const count = (side: Side, language?: string) =>
    String(
      sides[side]?.preferred.filter((item) => !language || item.language === language).length ??
        "—",
    );

  const languages = [...new Set(cases.map((item) => item.language))];
  const tied = cases.filter((item) => item.result === "tie").length;
  const unresolved = cases.filter((item) => item.result === "unresolved").length;

  return [
    [
      `Cases the readers preferred, of ${cases.length} (${tied} tied, ${unresolved} unresolved)`,
      count("incumbent"),
      count("challenger"),
    ],
    ...(languages.length > 1 && unresolved < cases.length
      ? languages.map((language): Row => [
          `– ${languageName(language)}`,
          count("incumbent", language),
          count("challenger", language),
        ])
      : []),
  ];
}

function toFlawRow({ runs }: Pick<FlawRow, "runs">, label: string): Row {
  return [label, String(runs.incumbent), String(runs.challenger)];
}

function flawRows({ cases, flaws, matched }: Summary): Row[] {
  const languages = new Map(cases.map((item) => [item.caseId, item.language]));

  return [...new Set(languages.values())].toSorted().flatMap((language) => {
    const runs = matched.filter((run) => languages.get(run.caseId) === language).length;
    const total = flaws.total.find((entry) => entry.language === language);

    return [
      toFlawRow(
        total ?? { runs: { challenger: 0, incumbent: 0 } },
        `Runs with a verified major problem or a failed check, of ${runs} in ${languageName(language)}`,
      ),
      ...flaws.rows
        .filter((entry) => entry.language === language)
        .map((entry) => toFlawRow(entry, `– ${entry.label}`)),
    ];
  });
}

function formatTable(summary: Summary, comparison: Comparison): string[] {
  const { challenger, incumbent } = summary.sides;
  const { variants } = comparison.manifest;

  const both = (label: string, format: (side: SideSummary | null) => string): Row => [
    label,
    format(incumbent),
    format(challenger),
  ];

  const name = (side: Side) => {
    const variant = variants[side];
    return variant ? `${DIRECTION_LABELS[side]}: ${variantName(variant)}` : "—";
  };

  const rows: Row[] = [
    releaseRow(comparison),
    both("Outputs / attempts", formatOutputs),
    both("Can't be used", (side) => side?.hardFailures.join("; ") || "—"),
    ...(variants.incumbent ? preferenceRows(summary) : []),
    ...flawRows(summary),
    both("Major problems no reader could verify", (side) => String(side?.unverified ?? "—")),
    [
      "USD per 1,000",
      formatCost(incumbent),
      `${formatCost(challenger)}${formatChange(incumbent?.costPer1000, challenger?.costPer1000)}`,
    ],
    [
      "p50 / p95 seconds",
      formatWait(incumbent),
      `${formatWait(challenger)}${formatChange(incumbent?.latency?.p50, challenger?.latency?.p50)}`,
    ],
  ];

  const table: Row[] = [
    ["", name("incumbent"), name("challenger")],
    ["---", "---", "---"],
    ...rows,
  ];

  return table.map(([label, current, rival]) =>
    [`| ${label}`, ...(variants.incumbent ? [current] : []), `${rival} |`].join(" | "),
  );
}

export function formatReport(summary: Summary, comparison: Comparison) {
  const { manifest } = comparison;
  const { priorities } = manifest;

  return [
    `## ${manifest.question}\n`,
    ...formatTable(summary, comparison),
    "",
    `Comes first here: ${priorities.first}. ${priorities.reason}. Read by: ${priorities.reads}. Waits: ${priorities.waits}.`,
    ...(summary.gaps.length > 0
      ? ["", "**Still missing:**", ...summary.gaps.map((gap) => `- ${gap}`)]
      : []),
    ...(manifest.variants.incumbent ? ["", RULE] : []),
    ...(summary.preferences.length > 0 ? ["", "### Readers preferred"] : []),
    ...summary.preferences.flatMap((row) => [
      "",
      `**${row.label}**`,
      ...preferenceLines(row),
      ...row.byLanguage.flatMap((language) => [
        "",
        languageName(language.language),
        ...preferenceLines(language),
      ]),
    ]),
    "",
    "### Cases",
    "",
    `Inspect a run with \`pnpm --filter evals eval:comparison case --task ${manifest.taskId} --id ${manifest.id} --case <id> --run <number>\`.`,
    ...summary.cases.map(
      (item) =>
        `${item.language} ${item.caseId}: ${DIRECTION_LABELS[item.result]}. Readers: ${readerVotes(item)}. Blind read: ${item.owner ? DIRECTION_LABELS[item.owner] : "unread"}.${
          item.adjudication
            ? ` Your ruling: ${DIRECTION_LABELS[item.adjudication.direction]}. ${item.adjudication.reason}`
            : ""
        }`,
    ),
    ...summary.readers.map(
      (reader) =>
        `${reader.model}: own-family preference ${reader.ownWins}/${reader.ownOpportunities}, owner agreement ${reader.ownerAgrees}/${reader.ownerCompared}, failed packets ${reader.failedPackets}.`,
    ),
    ...comparison.checks.map(
      (check) =>
        `${check.caseId}, run ${check.run} · ${DIRECTION_LABELS[check.side]} ${check.name}: ${checkText(check)}`,
    ),
    ...uncheckedAnswerKeys(comparison).map(
      ({ caseId, run, side }) =>
        `${caseId}, run ${run} · ${DIRECTION_LABELS[side]} answer keys: unchecked.`,
    ),
    `Delivery sample frozen ${manifest.date}.\n`,
  ].join("\n");
}

/** One line per comparison: enough to pick the one to open. */
export function summaryLine({ cases, flaws, sides }: Summary, comparison: Comparison): string {
  const major = (side: Side) => flaws.total.reduce((sum, row) => sum + row.runs[side], 0);

  if (!comparison.manifest.variants.incumbent) {
    return `${plural(major("challenger"), "run")} with a verified major problem or a failed check`;
  }

  const wins = (side: Side) => sides[side]?.preferred.length ?? 0;
  const change = formatChange(sides.incumbent?.costPer1000, sides.challenger?.costPer1000);

  return `readers preferred the challenger in ${wins("challenger")} and the current one in ${wins("incumbent")} of ${plural(cases.length, "case")}; runs with major problems ${major("challenger")} against ${major("incumbent")}; cost${change || " unknown"}`;
}

type PreferenceRow = Summary["preferences"][number];

function preferenceText({ challenger, incumbent, tie }: PreferenceRow["total"]) {
  return `Current ${incumbent} · Challenger ${challenger} · Tie ${tie}`;
}

function preferenceLines({
  families,
  lean,
  total,
}: Pick<PreferenceRow, "families" | "lean" | "total">) {
  return [
    preferenceText(total),
    ...(lean ? [preferenceLeanLabel(lean)] : []),
    ...families.map((family) => `- ${familyLabel(family.family)} · ${preferenceText(family)}`),
  ];
}

function checkText(check: Comparison["checks"][number]) {
  if (check.name === "answer keys" && check.total === 0 && check.passed === 0) {
    return "none to check.";
  }

  const blocking = check.blockingProblems?.length
    ? ` Blocks saving: ${check.blockingProblems.join(" ")}`
    : "";

  return `${check.passed}/${check.total}. ${check.problems.join(" ")}${blocking}`;
}
