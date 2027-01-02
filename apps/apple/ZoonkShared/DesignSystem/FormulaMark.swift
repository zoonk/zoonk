import SwiftUI

/// Attached to the first character so nested enclosures retain their own bounds.
struct FormulaMark: AttributedStringKey, Hashable {
  typealias Value = [FormulaMark]
  static let name = "formula-mark"

  enum Kind: Hashable {
    case box, angle, rising, falling, cross, overbrace, underbrace
    case stack(Int)
  }

  let kind: Kind
  let length: Int

  struct Span: Equatable {
    let kind: Kind
    let range: Range<Int>
  }

  static func spans(in text: AttributedString) -> [Span] {
    guard text.runs.contains(where: { $0[Self.self] != nil }) else { return [] }
    var offset = 0
    return text.runs.flatMap { run -> [Span] in
      let length = String(text[run.range].characters).utf16.count
      defer { offset += length }
      guard let marks = run[Self.self] else { return [] }
      var start = offset
      return text[run.range].characters.flatMap { character -> [Span] in
        defer { start += String(character).utf16.count }
        return marks.map { Span(kind: $0.kind, range: start..<(start + $0.length)) }
      }
    }
  }

  static func hasStackedWords(in text: AttributedString) -> Bool {
    guard text.characters.contains(" ") else { return false }
    let string = String(text.characters) as NSString
    return spans(in: text).contains { span in
      guard case .stack = span.kind else { return false }
      return string.substring(with: NSRange(span.range)).contains(" ")
    }
  }

  static func draw(
    _ marks: [Span], glyphs: [Text.Layout.RunSlice], start: Text.Layout.CharacterIndex,
    in context: inout GraphicsContext
  ) {
    let offsets = glyphs.map { glyph in glyph.characterIndices.map { start.distance(to: $0) } }
    var shifts = Array(repeating: CGFloat.zero, count: glyphs.count)

    func indices(_ range: Range<Int>) -> [Int] {
      glyphs.indices.filter { offsets[$0].contains(where: range.contains) }
    }

    func bounds(_ indices: [Int]) -> CGRect {
      indices.reduce(.null) { rect, index in
        rect.union(glyphs[index].typographicBounds.rect.offsetBy(dx: shifts[index], dy: 0))
      }
    }

    for span in marks.sorted(by: { $0.range.count < $1.range.count }) {
      guard case .stack(let split) = span.kind else { continue }
      let middle = span.range.lowerBound + split
      let left = indices(span.range.lowerBound..<middle)
      let right = indices(middle..<span.range.upperBound)
      guard !left.isEmpty, !right.isEmpty else { continue }
      let center = bounds(left + right).midX
      for group in [left, right] {
        let shift = center - bounds(group).midX
        for index in group { shifts[index] += shift }
      }
    }

    for (index, glyph) in glyphs.enumerated() {
      var copy = context
      copy.translateBy(x: shifts[index], y: 0)
      copy.draw(glyph)
    }

    for span in marks {
      let rect = bounds(indices(span.range))
      guard !rect.isNull else { continue }
      let path = path(span.kind, rect: rect)
      context.stroke(path, with: .foreground, lineWidth: max(1, rect.height * 0.045))
    }
  }

  private static func path(_ kind: Kind, rect: CGRect) -> Path {
    let bounds = rect.insetBy(dx: 0.5, dy: rect.height * 0.09)
    let left = bounds.minX
    let right = bounds.maxX
    let top = bounds.minY
    let bottom = bounds.maxY
    var path = Path()

    switch kind {
    case .stack: break
    case .box: path.addRect(bounds)
    case .angle:
      path.addLines([
        CGPoint(x: left, y: top), CGPoint(x: right, y: top), CGPoint(x: right, y: bottom),
      ])
    case .rising, .falling, .cross:
      if kind != .falling {
        path.addLines([CGPoint(x: left, y: bottom), CGPoint(x: right, y: top)])
      }
      if kind != .rising {
        path.addLines([CGPoint(x: left, y: top), CGPoint(x: right, y: bottom)])
      }
    case .overbrace, .underbrace:
      let y = kind == .overbrace ? top : bottom
      let height = rect.height * (kind == .overbrace ? -0.14 : 0.14)
      for x in [left, right] {
        path.move(to: CGPoint(x: x, y: y))
        path.addCurve(
          to: CGPoint(x: bounds.midX, y: y + height),
          control1: CGPoint(x: x, y: y + height), control2: CGPoint(x: bounds.midX, y: y))
      }
    }
    return path
  }
}
