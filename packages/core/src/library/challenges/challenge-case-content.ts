import { type WrittenChallengeCase } from "@zoonk/ai/tasks/challenge/challenge-schema";
import { checkDrawnVisual } from "../quality/_utils/drawn-visuals";
import { findUnboundSourceCredit } from "../quality/_utils/source-credit";
import { type DataTables } from "../quality/_utils/table-cells";
import {
  drawsWithCharacters,
  getChartProblems,
  pointsAtFigure,
} from "../quality/_utils/visual-references";
import { normalizeMapVisual } from "../quality/map-visuals";
import { validateChapterCase } from "../simulations/chapter-case-validate";
import { caseContentSchema } from "../steps/contract/chapter-case-content";
import { type ChallengeVisual, describeContentIssues } from "../steps/contract/step-contract";
import { toChallengeGraph, toChapterCase } from "./challenge-case";
import { getChallengeEditableTexts } from "./challenge-edits";
import { type ChallengeLessonSpec } from "./challenge-lesson-spec";

type WrittenPanel = WrittenChallengeCase["panels"][number];

function listPanels(written: WrittenChallengeCase): WrittenPanel[] {
  const later = written.nodes.flatMap((node) =>
    node.choices.flatMap((choice) => (choice.timeJump?.panel ? [choice.timeJump.panel] : [])),
  );

  return [...written.panels, ...later];
}

/** The player shows a metric's value as one large line, so a chart drawn in text wraps into a jumble of numbers. */
function getMultilineMetricProblems(written: WrittenChallengeCase): string[] {
  return listPanels(written).flatMap((panel) =>
    panel.metrics.flatMap((metric) =>
      /[\r\n]/u.test(`${metric.label}${metric.value}`)
        ? [
            `Panel metric "${metric.label}" runs over several lines: a metric is a short label and value, so give a chart's or table's data as separate metrics`,
          ]
        : [],
    ),
  );
}

function chartTexts(visual: ChallengeVisual): string[] {
  if (visual.kind === "map") {
    return [
      visual.title,
      ...visual.classes.flatMap((item) => [
        item.label,
        ...item.regions.map((region) => region.name),
      ]),
    ];
  }

  const names = visual.series.map(({ name }) => name);

  const labels =
    visual.kind === "plot"
      ? [
          visual.xLabel,
          visual.xUnit,
          visual.yLabel,
          visual.yUnit,
          ...visual.references.map(({ label }) => label),
          ...visual.series.flatMap(({ points }) => points.map(({ label }) => label)),
        ]
      : [visual.categoryLabel, visual.valueLabel, visual.unit, ...visual.categories];

  return [visual.title, visual.source, ...names, ...labels].filter((text) => text !== null);
}

function getWrittenVisualProblems({
  language,
  tables,
  written,
}: {
  language: string;
  tables: DataTables;
  written: WrittenChallengeCase;
}): string[] {
  const pointsAtChart = (text: string) => pointsAtFigure({ kind: "data", language, text });
  const visuals = written.nodes.flatMap(({ visual }) => (visual ? [visual] : []));

  const editableTexts = getChallengeEditableTexts(written);
  const credit = findUnboundSourceCredit({ texts: editableTexts });
  const texts = [...editableTexts, ...visuals.flatMap((visual) => chartTexts(visual))];

  const decisions = written.nodes.flatMap(({ id, choices, messages, prompt, visual }) => {
    if (visual) {
      const visualCredit = findUnboundSourceCredit({ texts: [], visual });

      return [
        ...checkDrawnVisual({ tables, visual }),
        ...getChartProblems({ language, visual }),
        ...(visualCredit ? [visualCredit] : []),
      ].map((problem) => `Decision "${id}": ${problem}`);
    }

    const decisionTexts = [
      prompt,
      ...messages.map(({ text }) => text),
      ...choices.map(({ text }) => text),
    ];

    return decisionTexts.some((text) => pointsAtChart(text))
      ? [
          `Decision "${id}" points at a chart or map but shows none: give that decision one or remove the reference.`,
        ]
      : [];
  });

  const endings = written.endings.flatMap(({ id, outcome }) =>
    pointsAtChart(outcome)
      ? [
          `Ending "${id}" points at a chart or map: name the result in words, since the ending shows neither.`,
        ]
      : [],
  );

  return [
    ...decisions,
    ...endings,
    ...(credit ? [credit] : []),
    ...(texts.some((text) => drawsWithCharacters(text))
      ? [
          "The challenge draws a chart or diagram with characters: use a decision's visual for data and keep the words plain.",
        ]
      : []),
  ];
}

function normalizeChallengeMaps({
  language,
  written,
}: {
  language: string;
  written: WrittenChallengeCase;
}): WrittenChallengeCase {
  return {
    ...written,
    nodes: written.nodes.map((node) =>
      node.visual?.kind === "map"
        ? { ...node, visual: normalizeMapVisual({ language, visual: node.visual }) }
        : node,
    ),
  };
}

/** What the conversion can't keep: a missing start, and moves on meters the case doesn't have. */
function getGraphProblems(written: WrittenChallengeCase): string[] {
  const meters = new Set(written.meters.map((meter) => meter.id));

  return [
    ...(written.nodes.some((node) => node.id === written.startNodeId)
      ? []
      : ["The case must start with a decision"]),
    ...written.nodes.flatMap((node) =>
      node.choices.flatMap((choice) =>
        choice.effects
          .filter((effect) => !meters.has(effect.meter))
          .map((effect) => `Choice "${choice.id}" moves unknown meter "${effect.meter}"`),
      ),
    ),
  ];
}

/** The written graph as a `simulation` step's case, or the problems that keep it from publishing. */
export function checkWrittenChallenge({
  language,
  tables,
  variant,
  written,
}: {
  language: string;
  tables: DataTables;
  variant: ChallengeLessonSpec["variant"];
  written: WrittenChallengeCase;
}) {
  const normalized = normalizeChallengeMaps({ language, written });

  const parsed = caseContentSchema.safeParse({
    case: toChapterCase(toChallengeGraph({ variant, written: normalized })),
    screen: { kind: "case" },
  });

  const problems = [
    ...getGraphProblems(normalized),
    ...getMultilineMetricProblems(normalized),
    ...getWrittenVisualProblems({ language, tables, written: normalized }),
  ];

  if (!parsed.success) {
    return { content: null, problems: [...describeContentIssues(parsed.error), ...problems] };
  }

  const paths = validateChapterCase(parsed.data.case).map((issue) => issue.message);
  const all = [...paths, ...problems];

  return { content: all.length === 0 ? parsed.data : null, problems: all };
}
