import SwiftUI

/// New terms are the text's bold runs, which stay bold so color is never the only cue.
struct RichTextMarks: Equatable {
  /// A quote of the text, in its markup, underlined where it first shows.
  var underline: String?
  var highlightsTerms = false
}

/// In UTF-16 offsets of the text as drawn, which is how `Text.Layout` numbers the characters its
/// glyphs come from.
struct InlineMarks: Equatable {
  /// Each phrase's words, so a line that breaks after one ends its stroke at the word, not at the
  /// space after it.
  var underlines: [[Range<Int>]] = []
  var terms: [Range<Int>] = []
  var code: [Range<Int>] = []
  var formulas: [FormulaMark.Span] = []
  /// Right-to-left text ends its phrases where the stroke starts, so its strokes leave out the
  /// closing hook.
  var hooks = true

  var isEmpty: Bool { underlines.isEmpty && terms.isEmpty && code.isEmpty && formulas.isEmpty }

  init(underlines: [[Range<Int>]] = [], terms: [Range<Int>] = []) {
    self.underlines = underlines
    self.terms = terms
  }

  /// `underline` is the phrase as drawn, without its markup.
  init(_ text: AttributedString, underline: String?, highlightsTerms: Bool) {
    underlines =
      underline.flatMap { phrase in
        text.range(of: phrase).map {
          [Self.words(in: Self.offsets(of: $0, in: text), of: String(text.characters))]
        }
      } ?? []
    formulas = FormulaMark.spans(in: text)
    code = text.runs.compactMap { run in
      InlineCode.isCode(run.inlinePresentationIntent) ? Self.offsets(of: run.range, in: text) : nil
    }

    guard highlightsTerms else {
      return
    }

    terms = text.runs.compactMap { run in
      run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true
        ? Self.offsets(of: run.range, in: text) : nil
    }
  }

  private static func offsets(of range: Range<AttributedString.Index>, in text: AttributedString)
    -> Range<Int>
  {
    let start = String(text.characters[text.startIndex..<range.lowerBound]).utf16.count
    return start..<(start + String(text.characters[range]).utf16.count)
  }

  init(underlining parts: [(text: String, isMarked: Bool)], hooks: Bool = true) {
    self.hooks = hooks
    let sentence = parts.map(\.text).joined()
    var start = 0

    underlines = parts.compactMap { part in
      let range = start..<(start + part.text.utf16.count)
      start = range.upperBound
      return part.isMarked ? Self.words(in: range, of: sentence) : nil
    }
  }

  private static func words(in range: Range<Int>, of text: String) -> [Range<Int>] {
    let units = Array(text.utf16)
    var words: [Range<Int>] = []
    var start: Int?

    for offset in range {
      let isSpace = Unicode.Scalar(units[offset])?.properties.isWhitespace == true

      if isSpace, let wordStart = start {
        words.append(wordStart..<offset)
        start = nil
      } else if !isSpace, start == nil {
        start = offset
      }
    }

    if let start {
      words.append(start..<range.upperBound)
    }

    return words
  }
}

extension View {
  @ViewBuilder
  func handMarks(_ marks: InlineMarks) -> some View {
    if marks.isEmpty {
      self
    } else {
      textRenderer(HandMarksRenderer(marks: marks))
    }
  }
}

/// Drawn line by line so the marks wrap with the text, and sized from each line's metrics so they
/// follow Dynamic Type.
struct HandMarksRenderer: TextRenderer {
  let marks: InlineMarks

  /// Below and above only: SwiftUI lays a text out wider by its renderer's side padding than it
  /// measured it, so a line near the edge wraps later than the text's height counts on.
  var displayPadding: EdgeInsets {
    EdgeInsets(top: 2, leading: 0, bottom: 10, trailing: 0)
  }

  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    let isStrong = context.environment.colorSchemeContrast == .increased
    let lines = layout.map { line in line.flatMap { $0 } }
    // The layout numbers characters from a base it doesn't expose: the text's first glyph's.
    guard let start = lines.joined().flatMap(\.characterIndices).min() else {
      return
    }

    let phrases = marks.underlines.map { words in
      let spans = lines.map { glyphs in Self.span(of: words, in: glyphs, from: start) }
      let underline = zip(layout, spans).first { $0.1 != nil }.map { line, _ in
        HandUnderline(
          widths: spans.compactMap { $0.map { $0.upperBound - $0.lowerBound } },
          em: line.typographicBounds.descent / Self.descentPerEm, hooks: marks.hooks)
      }
      return (spans: spans, underline: underline)
    }
    var slices = phrases.map { $0.underline?.slices.makeIterator() }

    for (index, (line, glyphs)) in zip(layout, lines).enumerated() {
      let bounds = line.typographicBounds

      for code in marks.code {
        if let chip = Self.chip(of: code, in: glyphs, from: start, lineStart: bounds.rect.minX) {
          context.fill(
            Path(roundedRect: chip, cornerRadius: Radius.sm, style: .continuous),
            with: .color(.muted))
        }
      }

      for term in marks.terms {
        if let span = Self.span(of: [term], in: glyphs, from: start) {
          let rect = CGRect(
            x: span.lowerBound - 3, y: bounds.origin.y - bounds.ascent * 0.86,
            width: span.upperBound - span.lowerBound + 6,
            height: bounds.ascent * 0.86 + bounds.descent)
          context.fill(
            Path(roundedRect: rect, cornerRadius: min(5, rect.height / 4), style: .continuous),
            with: .color(.warning.opacity(isStrong ? 0.4 : 0.22)))
        }
      }

      for (phrase, (spans, underline)) in phrases.enumerated() {
        if let span = spans[index], let slice = slices[phrase]?.next(), let underline {
          Self.stroke(
            slice, of: underline, at: CGPoint(x: span.lowerBound, y: bounds.origin.y),
            in: &context)
        }
      }

      if marks.formulas.isEmpty {
        context.draw(line)
      } else {
        FormulaMark.draw(marks.formulas, glyphs: glyphs, start: start, in: &context)
      }
    }
  }

  /// Main's chip around a line's piece of inline code, 2 points above and below its glyphs. The text
  /// keeps the padding beside the run (`InlineCode.drawn`), the end's inside its last glyph; where
  /// the run splits over two lines, each piece ends flush, so it never reaches past the column.
  private static func chip(
    of range: Range<Int>, in glyphs: [Text.Layout.RunSlice], from start: Text.Layout.CharacterIndex,
    lineStart: CGFloat
  ) -> CGRect? {
    let marked = glyphs.filter { glyph in
      glyph.characterIndices.contains { range.contains(start.distance(to: $0)) }
    }
    let rects = marked.map { $0.typographicBounds.rect }

    guard let minX = rects.map(\.minX).min(), let maxX = rects.map(\.maxX).max(),
      let minY = rects.map(\.minY).min(), let maxY = rects.map(\.maxY).max()
    else {
      return nil
    }

    let startsHere = marked.contains { glyph in
      glyph.characterIndices.contains { start.distance(to: $0) == range.lowerBound }
    }
    let left = startsHere ? max(minX - InlineCode.padding, lineStart) : minX

    return CGRect(x: left, y: minY - 2, width: maxX - left, height: maxY - minY + 4)
  }

  private static func span(
    of ranges: [Range<Int>], in glyphs: [Text.Layout.RunSlice],
    from start: Text.Layout.CharacterIndex
  ) -> ClosedRange<CGFloat>? {
    let marked = glyphs.filter { glyph in
      glyph.characterIndices.contains { index in
        ranges.contains { $0.contains(start.distance(to: index)) }
      }
    }
    let edges = marked.map { $0.typographicBounds.rect }

    guard let minX = edges.map(\.minX).min(), let maxX = edges.map(\.maxX).max() else {
      return nil
    }

    return minX...maxX
  }

  /// Geist's descent, a share of its size: how the stroke finds the text's size from its lines.
  private static let descentPerEm: CGFloat = 0.295

  private static func stroke(
    _ slice: HandUnderline.Slice, of underline: HandUnderline, at origin: CGPoint,
    in context: inout GraphicsContext
  ) {
    let place = { (points: [CGPoint]) in
      var path = Path()
      path.addLines(points.map { CGPoint(x: origin.x + $0.x, y: origin.y + $0.y) })
      return path
    }

    // The wave ends flat at the phrase's edges, so it starts where the text does; the hook's end
    // is round, as main's.
    context.stroke(
      place(slice.wave), with: .color(.warning),
      style: StrokeStyle(lineWidth: underline.weight, lineCap: .butt, lineJoin: .round))
    context.stroke(
      place(slice.hook), with: .color(.warning),
      style: StrokeStyle(lineWidth: underline.hookWeight, lineCap: .round, lineJoin: .round))
  }
}

/// Main's `hand-underline`: one stroke along the whole phrase, so a phrase that wraps gives each
/// line its slice of it and only the phrase's real end gets the hook. Stroke and hook stay inside
/// the phrase's width, so the hook never runs under the next character.
struct HandUnderline: Equatable {
  /// In points: across from where the phrase starts on its line, down from the line's baseline.
  struct Slice: Equatable {
    let wave: [CGPoint]
    let hook: [CGPoint]
  }

  let slices: [Slice]
  let weight: CGFloat
  let hookWeight: CGFloat

  /// Main's drawing, in its units: 24 to the em, the stroke 7 units under the box's top.
  private static let unitsPerEm: CGFloat = 24
  private static let hookCurve: [(CGPoint, CGPoint, CGPoint)] = [
    (CGPoint(x: 1.4, y: 7.3), CGPoint(x: 2.8, y: 7.1), CGPoint(x: 4, y: 6.1)),
    (CGPoint(x: 5.2, y: 5.1), CGPoint(x: 5.9, y: 3.9), CGPoint(x: 5.3, y: 3.4)),
  ]
  private static let hookBox: CGFloat = 7.2

  init(widths: [CGFloat], em: CGFloat, hooks: Bool = true) {
    let unit = em / Self.unitsPerEm
    let length = widths.reduce(0, +)
    // Main's hook is at most a fifth of the phrase and never wider than its full size, so "Is"
    // gets a nearly straight stroke.
    let hookWidth = min(length * 0.2, widths.last ?? 0, Self.hookBox * unit)
    let scale = hooks ? hookWidth / (Self.hookBox * unit) : 0
    let hookStart = length - Self.hookBox * unit * scale
    let starts = widths.indices.map { widths[..<$0].reduce(0, +) }
    let isLast = { (index: Int) in index == widths.count - 1 }

    slices = zip(starts, widths).enumerated().map { index, slice in
      let (start, width) = slice
      let count = max(Int((width / (em * 0.15)).rounded(.up)), 1)
      let wave: [CGPoint] = (0...count).map { step in
        let distance = start + width * CGFloat(step) / CGFloat(count)
        return CGPoint(x: distance - start, y: Self.depth(at: distance, em: em))
      }

      guard hooks, isLast(index) else {
        return Slice(wave: wave, hook: [])
      }

      // A smaller hook keeps its bottom on the stroke's lower edge, as main's does.
      let origin = CGPoint(
        x: hookStart - start,
        y: Self.depth(at: hookStart, em: em) + 1.4 * unit * (1 - scale))
      let place = { (point: CGPoint) in
        CGPoint(
          x: origin.x + point.x * unit * scale, y: origin.y + (point.y - 7) * unit * scale)
      }
      var hook = [place(.init(x: 0, y: 7))]
      var from = CGPoint(x: 0, y: 7)

      for (one, two, to) in Self.hookCurve {
        hook += (1...8).map { step in
          let t = CGFloat(step) / 8
          let u = 1 - t
          return place(
            CGPoint(
              x: u * u * u * from.x + 3 * u * u * t * one.x + 3 * u * t * t * two.x + t * t * t
                * to.x,
              y: u * u * u * from.y + 3 * u * u * t * one.y + 3 * u * t * t * two.y + t * t * t
                * to.y))
        }
        from = to
      }

      return Slice(wave: wave, hook: hook)
    }
    weight = 2.8 * unit
    hookWeight = weight * scale
  }

  static func depth(at distance: CGFloat, em: CGFloat) -> CGFloat {
    em * (0.287 - 0.044 * sin(2 * .pi * distance / (em * 4.5)))
  }
}
