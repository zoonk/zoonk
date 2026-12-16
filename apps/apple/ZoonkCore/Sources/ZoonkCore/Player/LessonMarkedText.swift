import Foundation

public struct LessonTextParts: Equatable {
  public struct Part: Equatable {
    public let text: String
    public let underline: String?
  }

  public let before: Part?
  public let example: Part?
  public let after: Part?

  public init(_ text: String, marks: StepMarks) {
    let text = RichTextBlock.lines(text).joined(separator: "\n")
    let quote = marks.example.map { RichTextBlock.lines($0).joined(separator: "\n") }
    let range = quote.flatMap { $0.isEmpty ? nil : text.range(of: $0) }
    let pieces: [Substring] =
      range.map { [text[..<$0.lowerBound], text[$0], text[$0.upperBound...]] } ?? [
        text[...], "", "",
      ]
    var underline = marks.underline.flatMap { $0.isEmpty ? nil : $0 }

    let parts = pieces.map { piece -> Part? in
      let trimmed = piece.trimmingCharacters(in: .whitespacesAndNewlines)

      guard !trimmed.isEmpty else {
        return nil
      }

      // The underline quotes the text without its bold marks, and may run through a bold term.
      let owned = underline.flatMap {
        trimmed.replacingOccurrences(of: "**", with: "").contains($0) ? $0 : nil
      }

      if owned != nil {
        underline = nil
      }

      return Part(text: trimmed, underline: owned)
    }

    before = parts[0]
    example = parts[1]
    after = parts[2]
  }
}

/// The strip and the full map share each idea's position, clockwise from the trailing corner.
public struct LessonIdeaSlot: Equatable, Sendable {
  /// -1 leading, 0 centered, 1 trailing.
  public let column: Int
  /// The center's row is 0.
  public let row: Int

  public static func slots(count: Int) -> [LessonIdeaSlot] {
    guard count > 2 else {
      switch count {
      case 1: return [Self(column: 0, row: 1)]
      case 2: return [Self(column: -1, row: 1), Self(column: 1, row: 1)]
      default: return []
      }
    }

    let rows = [-1] + (1..<(count / 2))
    var slots = rows.map { Self(column: 1, row: $0) }
    if !count.isMultiple(of: 2) {
      slots.append(Self(column: 0, row: count / 2))
    }
    return slots + rows.reversed().map { Self(column: -1, row: $0) }
  }

  /// The rows the slots span, the center's included.
  public static func rows(of slots: [LessonIdeaSlot]) -> ClosedRange<Int> {
    let rows = slots.map(\.row)
    return min(0, rows.min() ?? 0)...max(0, rows.max() ?? 0)
  }

  /// Where each slot's idea sits around `center`, these gaps apart.
  public static func points(of slots: [LessonIdeaSlot], around center: CGPoint, gaps: CGSize)
    -> [CGPoint]
  {
    slots.map { slot in
      CGPoint(
        x: center.x + CGFloat(slot.column) * gaps.width,
        y: center.y + CGFloat(slot.row) * gaps.height)
    }
  }
}
