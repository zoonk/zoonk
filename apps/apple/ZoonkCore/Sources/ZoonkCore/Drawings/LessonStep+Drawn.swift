import Foundation

extension LessonStep {
  public var drawnOpening: DrawnOpening? {
    if case .hook(let content) = content { content.drawn } else { nil }
  }

  public var drawnExplanation: DrawnExplanation? {
    if case .explanation(let content) = content { content.drawn } else { nil }
  }

  public var drawnBoard: DrawnBoard? {
    if case .activity(let content) = content { content.drawn } else { nil }
  }

  /// Read like any explanation, but it's their turn.
  public var isDrawnTry: Bool {
    if case .attempt = drawnExplanation { true } else { false }
  }

  /// The screen as this version can show it: without the lesson's drawing, or with a place the
  /// drawing doesn't have, it keeps to its own words.
  public func drawable(on book: DrawingBook?) -> LessonStep {
    guard let book else { return withoutDrawn }

    let has = { (drawing: String, places: [Int]) in
      drawing == book.id && places.allSatisfy(book.places.indices.contains)
    }
    let fits =
      switch drawnExplanation {
      case .still(let still): has(still.drawing, [still.place])
      case .watch(let watch): has(watch.drawing, [watch.start, watch.place])
      case .attempt(let attempt):
        has(attempt.drawing, [attempt.start] + attempt.works.places.prefix(1))
      case .uses: true
      case nil: drawnBoard.map { has($0.drawing, $0.endings.map(\.place)) } ?? true
      }

    return fits ? self : withoutDrawn
  }
}
