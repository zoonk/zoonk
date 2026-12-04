import SwiftUI

/// Main's `HeardWordLabel`: a word as heard, in a lesson's words as heard or in a pronunciation
/// sentence.
struct HeardWordText: View {
  let word: SpokenHeard.Word

  var body: some View {
    word.heardText()
      .textRenderer(WordMarks())
      .accessibilityLabel(word.heardLabel)
  }
}

extension SpokenHeard.Word {
  /// Main's `HEARD_WORD_TONE`, never by color alone: a different word is underlined with a wave and
  /// a missed one struck through. `fill` sets a soft fill behind it; a text that sets this in a
  /// sentence draws it with `WordMarks`.
  func heardText(fill: Color? = nil) -> Text {
    let word = Text(verbatim: text)

    switch status {
    case .correct:
      return word.foregroundStyle(.successText)
        .customAttribute(WordMark(fill: fill))
    case .different:
      return word.foregroundStyle(.destructiveText)
        .customAttribute(WordMark(fill: fill, line: .wavy(.destructiveText)))
    case .missed:
      return word.strikethrough().foregroundStyle(.mutedForeground)
        .customAttribute(WordMark(fill: fill))
    }
  }

  var heardLabel: Text {
    switch status {
    case .correct:
      Text(verbatim: text)
    case .different:
      Text(
        "\(text) (heard as \(heard ?? ""))", tableName: "Player",
        comment: "VoiceOver: a spoken word that sounded like another; the second is what was heard")
    case .missed:
      Text(
        "\(text) (not heard)", tableName: "Player",
        comment: "VoiceOver: a word missing from a spoken answer")
    }
  }
}

/// A word to practice and how it sounds, spelled for the learner.
struct SoundsLikeLine: View {
  let word: String
  let respelling: String?
  let language: String

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      Text(word)
        .typeWeight(.semibold)
        .typesettingLanguage(.init(identifier: language))

      if let respelling {
        Text(
          "sounds like \(respelling)", tableName: "Player",
          comment: "How a word to practice sounds, spelled for the learner"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
    }
  }
}

/// Marks a word inside a text, for `WordMarks` to draw.
struct WordMark: TextAttribute {
  enum Line: Hashable {
    /// Main's `underline decoration-2`.
    case solid(Color)
    /// Main's `decoration-wavy`.
    case wavy(Color)
  }

  var fill: Color?
  var line: Line?
}

/// Draws each `WordMark` line by line, so a word marked inside a sentence wraps with it: main's
/// `rounded-md` fill behind the word and its line under it, sized from the line's metrics so they
/// follow Dynamic Type.
struct WordMarks: TextRenderer {
  /// Below only: SwiftUI lays a text out wider by its renderer's side padding than it measured it,
  /// so a line near the edge would wrap later than the text's height counts on.
  var displayPadding: EdgeInsets {
    EdgeInsets(top: 0, leading: 0, bottom: 4, trailing: 0)
  }

  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    for line in layout {
      let bounds = line.typographicBounds

      for (mark, word) in Self.marks(in: line) {
        if let fill = mark.fill {
          let rect = word.insetBy(dx: -2, dy: 0)
          context.fill(
            Path(roundedRect: rect, cornerRadius: Radius.md, style: .continuous),
            with: .color(fill))
        }

        switch mark.line {
        case .solid(let color):
          let weight = max(1.5, bounds.descent / 3)
          context.fill(
            Path(
              CGRect(
                x: word.minX, y: bounds.origin.y + bounds.descent * 0.45, width: word.width,
                height: weight)),
            with: .color(color))
        case .wavy(let color):
          context.stroke(
            Self.wave(
              from: word.minX, to: word.maxX, at: bounds.origin.y + bounds.descent * 0.6,
              size: bounds.descent),
            with: .color(color),
            style: StrokeStyle(lineWidth: max(1.25, bounds.descent / 4), lineCap: .round))
        case nil:
          break
        }
      }

      context.draw(line)
    }
  }

  /// Runs side by side with one mark, such as a word drawn partly in a fallback font, make one.
  private static func marks(in line: Text.Layout.Line) -> [(WordMark, CGRect)] {
    var marks: [(WordMark, CGRect)] = []
    var follows = false

    for run in line {
      guard let mark = run[WordMark.self] else {
        follows = false
        continue
      }

      let rect = run.typographicBounds.rect

      if follows, let last = marks.last, last.0 == mark {
        marks[marks.count - 1].1 = last.1.union(rect)
      } else {
        marks.append((mark, rect))
      }

      follows = true
    }

    return marks
  }

  /// A wave whose length follows the text's size, so a long word gets more waves, not wider ones.
  private static func wave(from minX: CGFloat, to maxX: CGFloat, at y: CGFloat, size: CGFloat)
    -> Path
  {
    let half = max(2, size * 0.5)
    let height = max(1, size * 0.22)
    var path = Path()
    var x = minX
    var up = true
    path.move(to: CGPoint(x: x, y: y))

    while x < maxX {
      let end = min(x + half, maxX)
      path.addQuadCurve(
        to: CGPoint(x: end, y: y),
        control: CGPoint(x: (x + end) / 2, y: y + (up ? -height : height) * 2 * (end - x) / half))
      x = end
      up.toggle()
    }

    return path
  }
}
