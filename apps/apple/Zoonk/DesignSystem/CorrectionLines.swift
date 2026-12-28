import SwiftUI

struct CorrectionLine: View {
  let parts: ChangedWords
  let isRight: Bool
  let label: Text
  var language: String?
  var style = TypeStyle.lead
  var size = NumberedRowSize.lesson

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    let (sentence, changed) = drawn
    let lineStyle = style.weight(.medium)
    let capHeight = lineStyle.uiFont(dynamicTypeSize, legibility: legibility).capHeight
    // Main's 20-point mark beside 18-point words, and 16 beside a row's 14, growing with them.
    let markSize = style.pointSize(dynamicTypeSize) * (style.size + 2) / style.size

    HStack(alignment: .firstTextBaseline, spacing: size == .row ? 8 : 12) {
      Image(systemName: isRight ? "checkmark" : "xmark")
        .resizable()
        .scaledToFit()
        .fontWeight(.semibold)
        .padding(markSize * 0.2)
        .frame(width: markSize, height: markSize)
        .foregroundStyle(isRight ? Color.success : .destructive)
        .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }
        .accessibilityHidden(true)

      Text(sentence)
        .foregroundStyle(Color(.foreground))
        .textRenderer(
          ChangedChipsRenderer(
            changed: changed, tint: (isRight ? Color.success : .destructive).opacity(0.12))
        )
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .typeStyle(lineStyle)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label)
    .accessibilityValue(Text(sentence))
  }

  private var drawn: (AttributedString, [[Range<Int>]]) {
    var sentence = AttributedString()

    for segment in parts.segments {
      var run = AttributedString(RichTextTypography.keepingSpacedMarks(segment.text))

      if segment.changed {
        run.foregroundColor = isRight ? .successText : .destructiveText

        // A line through a Han or kana character draws another one (了 struck reads as 子), so
        // those are only tinted.
        if !isRight,
          !segment.text.contains(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/)
        {
          run.strikethroughStyle = Text.LineStyle(
            pattern: .solid, color: Color.destructive.opacity(0.7))
        }
      }

      sentence += run
    }

    sentence.languageIdentifier = language
    return (
      sentence,
      InlineMarks(underlining: parts.segments.map { ($0.text, $0.changed) }).underlines
    )
  }
}

/// One chip per line where a run wraps, never under the space at a line's end.
struct ChangedChipsRenderer: TextRenderer {
  let changed: [[Range<Int>]]
  let tint: Color

  var displayPadding: EdgeInsets {
    EdgeInsets(top: 0, leading: 2, bottom: 0, trailing: 2)
  }

  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    let lines = layout.map { line in line.flatMap { $0 } }

    guard let start = lines.joined().flatMap(\.characterIndices).min() else {
      return
    }

    for (line, glyphs) in zip(layout, lines) {
      for words in changed {
        let rects = glyphs.filter { glyph in
          glyph.characterIndices.contains { index in
            words.contains { $0.contains(start.distance(to: index)) }
          }
        }
        .map(\.typographicBounds.rect)

        guard let minX = rects.map(\.minX).min(), let maxX = rects.map(\.maxX).max(),
          let minY = rects.map(\.minY).min(), let maxY = rects.map(\.maxY).max()
        else {
          continue
        }

        context.fill(
          Path(
            roundedRect: CGRect(x: minX - 2, y: minY, width: maxX - minX + 4, height: maxY - minY),
            cornerRadius: Radius.sm, style: .continuous),
          with: .color(tint))
      }

      context.draw(line)
    }
  }
}
