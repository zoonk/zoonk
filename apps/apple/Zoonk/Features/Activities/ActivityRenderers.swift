import Foundation

extension ActivityRendererRegistry {
  static let app = ActivityRendererRegistry(
    [
      .argumentBuilder,
      .beforeAfter,
      .board,
      .categorize,
      .causeEffectChain,
      .codeRunner,
      .codeTracer,
      .combinationGrid,
      .fillTable,
      .findError,
      .guessReveal,
      .keyboardFretboard,
      .labeledDiagram,
      .mapExplorer,
      .markText,
      .matchPairs,
      .notationPlayer,
      .play,
      .processOrder,
      .rhythmTapper,
      .scene,
      .sheet,
      .shortWriting, .sketch, .speak,
      .sourceComparison,
      .sqlPlayground,
      .stepSolver,
      .timeline,
    ] + ChartsActivities.renderers)
}
