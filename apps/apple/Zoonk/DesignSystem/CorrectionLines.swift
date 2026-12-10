import SwiftUI

/// Main's `getChangedWords`: where two sentences differ, word by word. The words both keep in order
/// (their longest common subsequence) stay plain and every other word is changed, so a word moved
/// to the end of "Ich rufe dich morgen an" marks "anrufe" against "rufe" and "an", not the whole
/// sentence. Each side comes back as its sentence in segments; spaces between a changed word and a
/// plain one stay plain, so a mark hugs its words. Sentences written without spaces, such as Chinese
/// or Japanese, compare by character.
struct ChangedWords: Equatable {
  struct Segment: Equatable {
    let text: String
    let changed: Bool
  }

  let segments: [Segment]

  var sentence: String { segments.map(\.text).joined() }

  init(_ segments: [Segment]) {
    self.segments = segments
  }

  static func of(answer: String, correct: String) -> (answer: ChangedWords, correct: ChangedWords) {
    let byCharacter =
      !answer.contains(where: \.isWhitespace)
      && !correct.contains(where: \.isWhitespace)
    let answerUnits = units(answer, byCharacter: byCharacter)
    let correctUnits = units(correct, byCharacter: byCharacter)
    let (answerKept, correctKept) = common(
      answerUnits.filter { !$0.isSpace }.map(\.text),
      correctUnits.filter { !$0.isSpace }.map(\.text))

    return (
      ChangedWords(segments(answerUnits, kept: answerKept)),
      ChangedWords(segments(correctUnits, kept: correctKept))
    )
  }

  private struct Unit {
    let text: String
    let isSpace: Bool
  }

  /// Words and the spaces between them, or each character.
  private static func units(_ text: String, byCharacter: Bool) -> [Unit] {
    var units: [Unit] = []

    for character in text {
      let isSpace = character.isWhitespace

      if !byCharacter, let last = units.last, last.isSpace == isSpace {
        units[units.count - 1] = Unit(text: last.text + String(character), isSpace: isSpace)
      } else {
        units.append(Unit(text: String(character), isSpace: isSpace))
      }
    }

    return units
  }

  /// Which words of each side belong to their longest common subsequence. Of two equally long ones,
  /// it keeps the one that changes the earlier words of `correct`.
  private static func common(_ one: [String], _ other: [String]) -> ([Bool], [Bool]) {
    var lengths = Array(
      repeating: Array(repeating: 0, count: other.count + 1), count: one.count + 1)

    for i in stride(from: one.count - 1, through: 0, by: -1) {
      for j in stride(from: other.count - 1, through: 0, by: -1) {
        lengths[i][j] =
          one[i] == other[j]
          ? lengths[i + 1][j + 1] + 1 : max(lengths[i + 1][j], lengths[i][j + 1])
      }
    }

    var oneKept = Array(repeating: false, count: one.count)
    var otherKept = Array(repeating: false, count: other.count)
    var i = 0
    var j = 0

    while i < one.count, j < other.count {
      if one[i] == other[j] {
        oneKept[i] = true
        otherKept[j] = true
        i += 1
        j += 1
      } else if lengths[i][j + 1] >= lengths[i + 1][j] {
        j += 1
      } else {
        i += 1
      }
    }

    return (oneKept, otherKept)
  }

  /// A space between two changed words joins their mark; any other space stays plain.
  private static func segments(_ units: [Unit], kept: [Bool]) -> [Segment] {
    var words = kept.makeIterator()
    let changed = units.map { $0.isSpace ? nil : !(words.next() ?? true) }
    var segments: [Segment] = []

    for (index, unit) in units.enumerated() {
      let isChanged =
        changed[index]
        ?? (changed[..<index].last { $0 != nil } == true
          && changed[(index + 1)...].first { $0 != nil } == true)

      if let last = segments.last, last.changed == isChanged {
        segments[segments.count - 1] = Segment(text: last.text + unit.text, changed: isChanged)
      } else {
        segments.append(Segment(text: unit.text, changed: isChanged))
      }
    }

    return segments
  }
}

/// Main's `ChangedLine`: a sentence behind a ✕ or a ✓, its changed words on a chip, struck and
/// tinted where it's wrong and tinted where it's right, in medium weight at `style`'s size; `row`
/// draws it in a page list. `label` is what VoiceOver says before the sentence, and `language` the
/// one it's written in.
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
        // Level with the middle of the first line's capitals (craft E6).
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

  /// The sentence, with each changed run's words for its chip.
  private var drawn: (AttributedString, [[Range<Int>]]) {
    var sentence = AttributedString()

    for segment in parts.segments {
      var run = AttributedString(segment.text)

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

/// Main's chip behind a changed run: rounded, as tall as its words' glyphs and 2 points wider on
/// each side, one chip per line where a run wraps, never under the space at a line's end. `changed`
/// holds each run's words.
private struct ChangedChipsRenderer: TextRenderer {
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
