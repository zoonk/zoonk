import Foundation

extension ActivityRendererRegistry {
  static let app = ActivityRendererRegistry(
    [
      .categorize,
      .codeRunner,
      .codeTracer,
      .findError,
      .keyboardFretboard,
      .mapExplorer,
      .matchPairs,
      .notationPlayer,
      .play,
      .processOrder,
      .rhythmTapper,
      .shortWriting,
      .sketch,
      .speak,
      .sqlPlayground,
      .timeline,
    ] + ChartsActivities.renderers)
}
