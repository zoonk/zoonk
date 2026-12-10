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
  /// Each underlined phrase's words, so a line that breaks after one ends the line's stroke at the
  /// word, not at the space after it. Each phrase gets a stroke of its own.
  var underlines: [[Range<Int>]] = []
  var terms: [Range<Int>] = []
  var code: [Range<Int>] = []
  /// Right-to-left text ends its phrases where the stroke starts, so its strokes leave out the
  /// closing flick.
  var flicks = true

  var isEmpty: Bool { underlines.isEmpty && terms.isEmpty && code.isEmpty }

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

  /// A sentence written in pieces, each marked piece underlined as its own phrase.
  init(underlining parts: [(text: String, isMarked: Bool)], flicks: Bool = true) {
    self.flicks = flicks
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
          unit: line.typographicBounds.descent / 9, flicks: marks.flicks)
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
            slice, of: underline,
            at: CGPoint(x: span.lowerBound, y: bounds.origin.y), isStrong: isStrong, in: &context)
        }
      }

      context.draw(line)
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

  private static func stroke(
    _ slice: HandUnderline.Slice, of underline: HandUnderline, at origin: CGPoint, isStrong: Bool,
    in context: inout GraphicsContext
  ) {
    let place = { (points: [CGPoint]) in
      var path = Path()
      path.addLines(points.map { CGPoint(x: origin.x + $0.x, y: origin.y + $0.y) })
      return path
    }

    context.stroke(
      place(slice.pen), with: .color(.warning),
      style: StrokeStyle(lineWidth: underline.weight, lineCap: .round, lineJoin: .round))
    context.stroke(
      place(slice.pass), with: .color(.warning.opacity(isStrong ? 1 : 0.65)),
      style: StrokeStyle(lineWidth: underline.weight / 2, lineCap: .round, lineJoin: .round))
  }
}

/// Lousa's hand-drawn underline: a pen stroke and a lighter second pass along the whole phrase. Its
/// wave keeps one length for the text's size, so a phrase that wraps gives each line its slice of the
/// same stroke instead of the whole squiggle squeezed into each, and only the phrase's real end lifts
/// into the closing flick, never a line break.
struct HandUnderline: Equatable {
  /// In points: across from where the phrase starts on its line, down from the line's baseline.
  struct Slice: Equatable {
    let pen: [CGPoint]
    let pass: [CGPoint]
  }

  let slices: [Slice]
  let weight: CGFloat

  /// `widths` are the phrase's widths on its lines, in order; `unit` is a ninth of the text's descent.
  init(widths: [CGFloat], unit: CGFloat, flicks: Bool = true) {
    let length = widths.reduce(0, +) / unit
    let inset = min(8, length * 0.06)
    let starts = widths.indices.map { widths[..<$0].reduce(0, +) / unit }

    slices = zip(starts, widths).map { start, width in
      let end = start + width / unit
      let trace = { (from: CGFloat, to: CGFloat, height: (CGFloat) -> CGFloat) -> [CGPoint] in
        guard to > from else {
          return []
        }

        let count = max(Int(((to - from) / 4).rounded(.up)), 1)

        return (0...count).map { step in
          let distance = from + (to - from) * CGFloat(step) / CGFloat(count)
          return CGPoint(x: (distance - start) * unit, y: height(distance) * unit)
        }
      }

      return Slice(
        pen: trace(start, end) { Self.pen(at: $0, along: length, flicks: flicks) },
        pass: trace(max(start, inset), min(end, length - inset), Self.pass(at:)))
    }
    weight = max(1.5, unit * 4.5)
  }

  /// How far below the baseline the pen is, in units, `distance` units along a phrase `length` long.
  /// Its wave depends only on the distance; the phrase's length only places the closing flick.
  static func pen(at distance: CGFloat, along length: CGFloat, flicks: Bool = true) -> CGFloat {
    let flick = min(28, length * 0.35)
    let lift = flicks ? max(0, distance - (length - flick)) / max(flick, 1) : 0

    return 8.8 + 1.4 * sin(2 * .pi * distance / 160 + 0.6)
      + 0.6 * sin(2 * .pi * distance / 91 + 2.1) - 3.5 * lift * lift
  }

  private static func pass(at distance: CGFloat) -> CGFloat {
    11.4 + 0.7 * sin(2 * .pi * distance / 210 + 1.7)
  }
}
