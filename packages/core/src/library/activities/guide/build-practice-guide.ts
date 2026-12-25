import { formatWithUnit } from "@zoonk/utils/math-answer";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import {
  type ActivityContentFor,
  type ActivityStepContent,
  type ActivityTemplateId,
} from "../activity-templates";
import { type GuideTurn, type PracticeGuide } from "./guide-contract";
import { type GuideBuilder, look, tool } from "./guide-turns";
import { areaModelGuide } from "./templates/area-model-guide";
import { argumentBuilderGuide } from "./templates/argument-builder-guide";
import { balanceGuide } from "./templates/balance-guide";
import { beforeAfterGuide } from "./templates/before-after-guide";
import { boardGuide } from "./templates/board-guide";
import { categorizeGuide } from "./templates/categorize-guide";
import { causeEffectChainGuide } from "./templates/cause-effect-chain-guide";
import { chartReaderGuide } from "./templates/chart-reader-guide";
import { codeTracerGuide } from "./templates/code-tracer-guide";
import { combinationGridGuide } from "./templates/combination-grid-guide";
import { distributionExplorerGuide } from "./templates/distribution-explorer-guide";
import { fillTableGuide } from "./templates/fill-table-guide";
import { findErrorGuide } from "./templates/find-error-guide";
import { formulaModelGuide } from "./templates/formula-model-guide";
import {
  codeRunnerGuide,
  patternTesterGuide,
  sqlPlaygroundGuide,
} from "./templates/gap-steps-guide";
import { geometryBoardGuide } from "./templates/geometry-board-guide";
import { guessRevealGuide } from "./templates/guess-reveal-guide";
import { keyboardFretboardGuide } from "./templates/keyboard-fretboard-guide";
import { labeledDiagramGuide } from "./templates/labeled-diagram-guide";
import { lineCrossingGuide } from "./templates/line-crossing-guide";
import { mapExplorerGuide } from "./templates/map-explorer-guide";
import { markTextGuide } from "./templates/mark-text-guide";
import { matchPairsGuide } from "./templates/match-pairs-guide";
import { moleculeBuilderGuide } from "./templates/molecule-builder-guide";
import { notationPlayerGuide } from "./templates/notation-player-guide";
import { numberLineGuide } from "./templates/number-line-guide";
import { patternTableGuide } from "./templates/pattern-table-guide";
import { processOrderGuide } from "./templates/process-order-guide";
import { randomSimulationGuide } from "./templates/random-simulation-guide";
import { sceneGuide } from "./templates/scene-guide";
import { sourceComparisonGuide } from "./templates/source-comparison-guide";
import { stepSolverGuide } from "./templates/step-solver-guide";
import { timelineGuide } from "./templates/timeline-guide";
import { unitCircleGuide } from "./templates/unit-circle-guide";
import { canFinish } from "./turn-progress";
import { guideWords } from "./words/guide-words";

const HELP = { nudgeAfterMs: 7000, showAfterMs: 14_000 };

/** A drawing to press looks less like a button than an answer does, so its help comes sooner. */
const DRAWING_HELP = { nudgeAfterMs: 3500, showAfterMs: 10_000 };

/** The recorder has its own screens, and a set on an instrument plays its score. */
type OwnScreens = "play" | "speak";

type GuidedTemplateId = Exclude<ActivityTemplateId, OwnScreens>;

/** A tool without turns of its own yet, or whose work can't be cut in steps, is played whole. */
const builders: { [Id in GuidedTemplateId]?: GuideBuilder<Id> } = {
  areaModel: areaModelGuide,
  argumentBuilder: argumentBuilderGuide,
  balance: balanceGuide,
  beforeAfter: beforeAfterGuide,
  board: boardGuide,
  categorize: categorizeGuide,
  causeEffectChain: causeEffectChainGuide,
  chartReader: chartReaderGuide,
  codeRunner: codeRunnerGuide,
  codeTracer: codeTracerGuide,
  combinationGrid: combinationGridGuide,
  distributionExplorer: distributionExplorerGuide,
  fillTable: fillTableGuide,
  findError: findErrorGuide,
  formulaModel: formulaModelGuide,
  geometryBoard: geometryBoardGuide,
  guessReveal: guessRevealGuide,
  keyboardFretboard: keyboardFretboardGuide,
  labeledDiagram: labeledDiagramGuide,
  lineCrossing: lineCrossingGuide,
  mapExplorer: mapExplorerGuide,
  markText: markTextGuide,
  matchPairs: matchPairsGuide,
  moleculeBuilder: moleculeBuilderGuide,
  notationPlayer: notationPlayerGuide,
  numberLine: numberLineGuide,
  patternTable: patternTableGuide,
  patternTester: patternTesterGuide,
  processOrder: processOrderGuide,
  randomSimulation: randomSimulationGuide,
  scene: sceneGuide,
  sourceComparison: sourceComparisonGuide,
  sqlPlayground: sqlPlaygroundGuide,
  stepSolver: stepSolverGuide,
  timeline: timelineGuide,
  unitCircle: unitCircleGuide,
};

function wholeTool({ prompt }: ActivityStepContent): GuideTurn {
  return {
    ask: prompt,
    id: "tool",
    move: { hasGoal: true, kind: "tool" },
    scene: [tool()],
    tell: null,
  };
}

function build<TId extends GuidedTemplateId>(
  content: ActivityContentFor<TId>,
  template: TId,
  { language, seed }: { language: string; seed: string },
) {
  return builders[template]?.({
    content,
    format: (value, unit) => formatWithUnit({ locale: language, unit, value }),
    language,
    order: (items, key) => seededShuffle(items, `${seed}:${key}`),
    words: guideWords(language),
  });
}

type GuideSource = { content: ActivityStepContent; language: string; seed: string };

/** Every turn a practice's fields give, one nobody could finish included, for the check before publishing. */
export function draftPracticeTurns({ content, language, seed }: GuideSource): GuideTurn[] | null {
  if (!content.practice || content.template === "play" || content.template === "speak") {
    return null;
  }

  const {
    after = null,
    opening = [],
    press = "continue",
    turns = [],
  } = build(content, content.template, { language, seed }) ?? {};

  const first = look("opening", content.practice.bridge.text, opening);

  return [
    { ...first, move: { after, kind: "look", press } },
    ...(turns.length === 0 ? [wholeTool(content)] : turns),
  ];
}

/** Null for an activity that isn't a practice, and for one with screens of its own. */
export function buildPracticeGuide(source: GuideSource): PracticeGuide | null {
  const turns = draftPracticeTurns(source);

  return (
    turns && {
      help: turns.some(({ move }) => move.kind === "tap") ? DRAWING_HELP : HELP,
      turns: turns.filter((turn) => canFinish(turn)),
    }
  );
}
