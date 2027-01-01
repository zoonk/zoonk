import SwiftUI

extension EnvironmentValues {
  /// Muted where the text around it is, as main's `[&_code]:text-inherit`.
  @Entry var inlineCodeColor = Color(.foreground)
}

/// A line of rich text with its inline code as main draws it: Geist Mono at 0.85 of the text around
/// it, in `inlineCodeColor`, on a muted chip that each line's piece of it keeps.
struct RichInlineText: View {
  let inline: RichInline
  var underline: String?
  var highlightsTerms = false

  @Environment(\.inlineCodeColor) private var codeColor
  @Environment(\.typeStyle) private var style
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  init(_ inline: RichInline, underline: String? = nil, highlightsTerms: Bool = false) {
    self.inline = inline
    self.underline = underline
    self.highlightsTerms = highlightsTerms
  }

  var body: some View {
    if let parts = FormulaText.split(inline.text) {
      VStack(alignment: .leading, spacing: 12) {
        ForEach(Array(parts.enumerated()), id: \.offset) { _, part in
          if part.display {
            DisplayFormula(inline: part.inline)
          } else {
            line(part.inline)
          }
        }
      }
    } else {
      line(inline)
    }
  }

  @ViewBuilder private func line(_ value: RichInline) -> some View {
    let inline = sized(InlineCode.opened(value))
    let hasCode = inline.text.runs.contains { InlineCode.isCode($0.inlinePresentationIntent) }
    let text = Text(
      InlineCode.drawn(inline, in: style, color: codeColor, legibility: legibilityWeight),
      legibility: legibilityWeight
    )
    .handMarks(InlineMarks(inline.text, underline: underline, highlightsTerms: highlightsTerms))

    if hasCode, style.lineHeight != nil {
      text.lineSpacing(0).lineHeight(.exact(points: style.rowHeight(dynamicTypeSize)))
    } else {
      text
    }
  }

  private func sized(_ value: RichInline) -> RichInline {
    var inline = value
    if style != .body {
      for run in inline.text.runs {
        if let script = run[LessonMath.Style.self] {
          var font = style
          font.size *= script.size
          inline.text[run.range][AttributeScopes.SwiftUIAttributes.FontAttribute.self] =
            font.runFont(dynamicTypeSize, legibility: legibilityWeight)
          inline.text[run.range][AttributeScopes.SwiftUIAttributes.BaselineOffsetAttribute.self] =
            style.pointSize(dynamicTypeSize) * script.offset
        }
      }
    }
    return inline
  }
}

enum InlineCode {
  /// Main's chip padding: the space kept on each side of a run, which its chip fills.
  static let padding: CGFloat = 2

  static func isCode(_ intent: InlinePresentationIntent?) -> Bool {
    intent?.contains(.code) == true
  }

  /// A run that opens the text has no character before it to keep its padding, so a no-break space
  /// a point wide keeps it: a character that draws nothing, such as a word joiner, leaves the
  /// layout, and its padding with it.
  static func opened(_ inline: RichInline) -> RichInline {
    guard let first = inline.text.runs.first, isCode(first.inlinePresentationIntent) else {
      return inline
    }

    var space = AttributedString("\u{00A0}")
    space.font = .system(size: 1)

    var opened = inline
    opened.text = space + inline.text
    return opened
  }

  /// Sets each code run in `style`'s inline code font and keeps the characters around it a chip's
  /// padding away. Only attributes change, so marks counted on `inline` still fit.
  static func drawn(
    _ inline: RichInline, in style: TypeStyle, color: Color, legibility: LegibilityWeight?
  ) -> RichInline {
    let runs = Array(inline.text.runs)

    guard runs.contains(where: { isCode($0.inlinePresentationIntent) }) else {
      return inline
    }

    let font = style.inlineCodeFont(legibility: legibility)
    var text = AttributedString()

    for (index, run) in runs.enumerated() {
      var piece = AttributedString(inline.text[run.range])
      let isCode = Self.isCode(run.inlinePresentationIntent)

      if isCode {
        if piece.characters.count <= 24 {
          piece = AttributedString(
            String(piece.characters).replacingOccurrences(of: " ", with: "\u{00A0}"),
            attributes: run.attributes)
        }
        piece.font = font
        piece.foregroundColor = color
        piece.inlinePresentationIntent = run.inlinePresentationIntent?.subtracting(.code)
      }

      let padsEnd =
        isCode || (index + 1 < runs.count && Self.isCode(runs[index + 1].inlinePresentationIntent))

      // Tracking, not kern: the tracking every type role sets turns a run's kern off.
      if padsEnd, let last = piece.characters.indices.last {
        piece[last...].tracking = padding
      }

      text += piece
    }

    var drawn = inline
    drawn.text = text
    return drawn
  }
}

extension CodeBreaks {
  static func inserted(into text: AttributedString) -> AttributedString {
    text.runs.reduce(into: AttributedString()) { result, run in
      result +=
        InlineCode.isCode(run.inlinePresentationIntent)
        ? AttributedString(
          insertedInLongWords(into: String(text[run.range].characters)),
          attributes: run.attributes)
        : AttributedString(text[run.range])
    }
  }
}
