import { type ActivityTemplateId } from "@zoonk/core/library/activities/activity-templates";
import {
  type ActivityRendererEntry,
  defineActivityRenderer,
} from "./_utils/define-activity-renderer";
import { languageRenderers } from "./activity-registry-languages";
import { musicRenderers } from "./activity-registry-music";
import { scienceRenderers } from "./activity-registry-science";
import { societyMoneyRenderers } from "./activity-registry-society-money";

export const activityRenderers: {
  [TId in ActivityTemplateId]: ActivityRendererEntry<TId>;
} = {
  areaModel: defineActivityRenderer({
    load: () =>
      import("./area-model/area-model-activity").then((module) => module.AreaModelActivity),
    template: "areaModel",
  }),
  argumentBuilder: defineActivityRenderer({
    explain: {
      load: () =>
        import("./argument-builder/argument-builder-explain").then(
          (module) => module.ArgumentBuilderExplain,
        ),
      when: () => true,
    },
    load: () =>
      import("./argument-builder/argument-builder-activity").then(
        (module) => module.ArgumentBuilderActivity,
      ),
    template: "argumentBuilder",
  }),
  balance: defineActivityRenderer({
    explain: {
      load: () => import("./balance/balance-explain").then((module) => module.BalanceExplain),
      when: () => true,
    },
    load: () => import("./balance/balance-activity").then((module) => module.BalanceActivity),
    template: "balance",
  }),
  beforeAfter: defineActivityRenderer({
    badge: "beforeAfter",
    load: () =>
      import("./before-after/before-after-activity").then((module) => module.BeforeAfterActivity),
    template: "beforeAfter",
  }),
  board: defineActivityRenderer({
    explain: {
      load: () => import("./board/board-activity").then((module) => module.PlacementCorrections),
      when: ({ content, isCorrect }) => !isCorrect && "mode" in content.fields,
    },
    load: () => import("./board/board-activity").then((module) => module.BoardActivity),
    practice: () => import("./board/board-result").then((module) => module.practice),
    template: "board",
  }),
  categorize: defineActivityRenderer({
    explain: {
      load: () =>
        import("./categorize/categorize-explain").then((module) => module.CategorizeExplain),
      when: ({ isCorrect }) => !isCorrect,
    },
    load: () =>
      import("./categorize/categorize-activity").then((module) => module.CategorizeActivity),
    restoreOnServer: true,
    template: "categorize",
  }),
  chartReader: defineActivityRenderer({
    load: () =>
      import("./chart-reader/chart-reader-activity").then((module) => module.ChartReaderActivity),
    template: "chartReader",
  }),
  codeRunner: defineActivityRenderer({
    load: () =>
      import("./code-runner/code-runner-activity").then((module) => module.CodeRunnerActivity),
    sandbox: true,
    template: "codeRunner",
  }),
  codeTracer: defineActivityRenderer({
    badge: "stepThrough",
    explain: {
      load: () =>
        import("./code-tracer/code-tracer-explain").then((module) => module.CodeTracerExplain),
      when: ({ isCorrect }) => !isCorrect,
    },
    load: () =>
      import("./code-tracer/code-tracer-activity").then((module) => module.CodeTracerActivity),
    template: "codeTracer",
  }),
  distributionExplorer: defineActivityRenderer({
    load: () =>
      import("./distribution-explorer/distribution-explorer-activity").then(
        (module) => module.DistributionExplorerActivity,
      ),
    template: "distributionExplorer",
  }),
  fillTable: defineActivityRenderer({
    answersOnCanvas: true,
    load: () =>
      import("./fill-table/fill-table-activity").then((module) => module.FillTableActivity),
    restoreOnServer: true,
    template: "fillTable",
  }),
  findError: defineActivityRenderer({
    explain: {
      load: () =>
        import("./find-error/find-error-explain").then((module) => module.FindErrorExplain),
      when: () => true,
    },
    load: () =>
      import("./find-error/find-error-activity").then((module) => module.FindErrorActivity),
    template: "findError",
  }),
  formulaModel: defineActivityRenderer({
    canvasAnswer: (_, __, shown) => shown,
    load: () =>
      import("./formula-model/formula-model-activity").then(
        (module) => module.FormulaModelActivity,
      ),
    numericQuestionAsTitle: ({ fields }) =>
      fields.variables.some(({ control }) => control === "answer"),
    restoreOnServer: true,
    template: "formulaModel",
  }),
  geometryBoard: defineActivityRenderer({
    badge: "dragCorner",
    explain: {
      load: () =>
        import("./geometry-board/geometry-board-explain").then(
          (module) => module.GeometryBoardExplain,
        ),
      when: () => true,
    },
    load: () =>
      import("./geometry-board/geometry-board-activity").then(
        (module) => module.GeometryBoardActivity,
      ),
    template: "geometryBoard",
  }),
  guessReveal: defineActivityRenderer({
    answersOnCanvas: true,
    badge: "estimateFirst",
    explain: {
      load: () =>
        import("./guess-reveal/guess-reveal-explain").then((module) => module.GuessRevealExplain),
      when: () => true,
    },
    load: () =>
      import("./guess-reveal/guess-reveal-activity").then((module) => module.GuessRevealActivity),
    template: "guessReveal",
  }),
  markText: defineActivityRenderer({
    explain: {
      load: () => import("./mark-text/mark-text-activity").then((module) => module.MarkTextResults),
      when: () => true,
    },
    load: () => import("./mark-text/mark-text-activity").then((module) => module.MarkTextActivity),
    practice: () => import("./mark-text/mark-text-practice").then((module) => module.practice),
    template: "markText",
  }),
  matchPairs: defineActivityRenderer({
    explain: {
      load: () =>
        import("./match-pairs/match-pairs-misses").then((module) => module.MatchPairsMisses),
      when: ({ isCorrect }) => !isCorrect,
    },
    load: () =>
      import("./match-pairs/match-pairs-activity").then((module) => module.MatchPairsActivity),
    template: "matchPairs",
  }),
  numberLine: defineActivityRenderer({
    load: () =>
      import("./number-line/number-line-activity").then((module) => module.NumberLineActivity),
    template: "numberLine",
  }),
  patternTester: defineActivityRenderer({
    canvasAnswer: ({ fields, practice }, answer) =>
      practice && answer?.kind === "revealed"
        ? { kind: "pattern", pattern: fields.solution }
        : undefined,
    explain: {
      load: () =>
        import("./pattern-tester/pattern-tester-explain").then(
          (module) => module.PatternTesterExplain,
        ),
      when: ({ isCorrect }) => !isCorrect,
    },
    load: () =>
      import("./pattern-tester/pattern-tester-activity").then(
        (module) => module.PatternTesterActivity,
      ),
    template: "patternTester",
  }),
  randomSimulation: defineActivityRenderer({
    badge: ({ fields }) => (fields.mode === "chance" ? "predictFirst" : null),
    explain: {
      load: () =>
        import("./random-simulation/random-simulation-explain").then(
          (module) => module.RandomSimulationExplain,
        ),
      when: ({ content }) => content.fields.mode === "sampling",
    },
    load: () =>
      import("./random-simulation/random-simulation-activity").then(
        (module) => module.RandomSimulationActivity,
      ),
    template: "randomSimulation",
  }),
  scene: defineActivityRenderer({
    load: () => import("./scene/scene-activity").then((module) => module.SceneActivity),
    restoreOnServer: true,
    template: "scene",
  }),
  sheet: defineActivityRenderer({
    answersOnCanvas: true,
    load: () => import("./sheet/sheet-activity").then((module) => module.SheetActivity),
    practice: () => import("./sheet/sheet-result").then((module) => module.practice),
    restoreOnServer: true,
    template: "sheet",
  }),
  shortWriting: defineActivityRenderer({
    answersOnCanvas: true,
    load: () =>
      import("./short-writing/short-writing-activity").then(
        (module) => module.ShortWritingActivity,
      ),
    practice: () => import("./short-writing/writing-result").then((module) => module.practice),
    template: "shortWriting",
  }),
  sketch: defineActivityRenderer({
    answersOnCanvas: true,
    load: () => import("./sketch/sketch-activity").then((module) => module.SketchCanvas),
    practice: () => import("./sketch/sketch-activity").then((module) => module.practice),
    template: "sketch",
  }),
  speak: defineActivityRenderer({
    answersOnCanvas: true,
    load: () => import("./speak/speak-panes").then((module) => module.SpeakPreview),
    template: "speak",
  }),
  sqlPlayground: defineActivityRenderer({
    explain: {
      load: () =>
        import("./sql-playground/sql-playground-explain").then(
          (module) => module.SqlPlaygroundExplain,
        ),
      when: () => true,
    },
    load: () =>
      import("./sql-playground/sql-playground-activity").then(
        (module) => module.SqlPlaygroundActivity,
      ),
    sandbox: true,
    template: "sqlPlayground",
  }),
  stepSolver: defineActivityRenderer({
    badge: "stepByStep",
    load: () =>
      import("./step-solver/step-solver-activity").then((module) => module.StepSolverActivity),
    template: "stepSolver",
  }),
  unitCircle: defineActivityRenderer({
    badge: "turnIt",
    load: () =>
      import("./unit-circle/unit-circle-activity").then((module) => module.UnitCircleActivity),
    template: "unitCircle",
  }),
  ...languageRenderers,
  ...musicRenderers,
  ...scienceRenderers,
  ...societyMoneyRenderers,
};
