import Foundation

extension LessonStep {
  public var drawnOpening: DrawnOpening? {
    if case .hook(let content) = content { content.drawn } else { nil }
  }

  public var drawnExplanation: DrawnExplanation? {
    if case .explanation(let content) = content { content.drawn } else { nil }
  }

  /// Something happens on this explanation before the lesson goes on: a drawing or a tool.
  package var isPlayed: Bool {
    switch drawnExplanation {
    case .watch, .attempt, .tool: true
    case .still, .uses, nil: false
    }
  }

  public var drawnBoard: DrawnBoard? {
    if case .activity(let content) = content { content.drawn } else { nil }
  }

  /// Read like any explanation, but it's their turn.
  public var isDrawnTry: Bool {
    if case .attempt = drawnExplanation { true } else { false }
  }

  /// A tool that does its thing in front of the learner, and what the lesson says about it.
  public var shownTool: ShownTool? {
    if case .tool(let tool) = drawnExplanation { tool } else { nil }
  }

  /// The screen as this version can show it: without the lesson's drawing, or with a place the
  /// drawing doesn't have, it keeps to its own words. A tool needs none, and pictures only need their
  /// icons, which a lesson without a drawing keeps itself (`hasIcons`).
  public func drawable(on book: DrawingBook?, hasIcons: Bool = false) -> LessonStep {
    let hasIcons = hasIcons || book != nil
    let has = { (drawing: String, places: [Int]) in
      guard let book else { return false }
      return drawing == book.id && places.allSatisfy(book.places.indices.contains)
    }
    let fits =
      switch drawnExplanation {
      case .still(let still): has(still.drawing, [still.place])
      case .watch(let watch): has(watch.drawing, [watch.start, watch.place])
      case .attempt(let attempt):
        has(attempt.drawing, [attempt.start] + attempt.works.places.prefix(1))
      case .uses: hasIcons
      case .tool(let tool):
        tool.rhythm != nil || shownTemplate.map(Self.shownTools.contains) == true
      case nil:
        drawnBoard.map { has($0.drawing, $0.endings.map(\.place)) }
          ?? (drawnOpening == nil || hasIcons)
      }

    return fits ? self : withoutDrawn
  }

  /// The tool in an explanation, as its template's name.
  package var shownTemplate: String? {
    if case .explanation(let content) = content { content.explore?.template } else { nil }
  }

  /// Those that do something by themselves: a program runs, a chord sounds.
  private static let shownTools: Set<String> = [
    "codeRunner", "keyboardFretboard", "notationPlayer", "sqlPlayground",
  ]
}
