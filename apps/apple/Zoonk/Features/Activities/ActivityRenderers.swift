import Foundation

extension ActivityRendererRegistry {
  static let app = ActivityRendererRegistry(
    [
      .beforeAfter,
      .categorize,
      .causeEffectChain,
      .codeRunner,
      .codeTracer,
      .combinationGrid,
      .findError,
      .guessReveal,
      .keyboardFretboard,
      .labeledDiagram,
      .mapExplorer,
      .matchPairs,
      .notationPlayer,
      .processOrder,
      .rhythmTapper,
      .ruleBoard,
      .slots,
      .sourceComparison,
      .sqlPlayground,
      .stepSolver,
      .timeline,
    ] + ChartsActivities.renderers)
}
