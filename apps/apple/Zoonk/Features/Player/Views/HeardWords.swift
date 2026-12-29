import SwiftUI

extension SpokenHeard.Word {
  /// The wave and `fill` draw only in a text that has `WordMarks`.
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

struct SoundsLikeLine: View {
  let word: String
  let respelling: String?
  var romanization: String?
  let language: String

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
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

      if let romanization {
        Text(verbatim: romanization)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}

struct WordMark: TextAttribute {
  enum Line: Hashable {
    case solid(Color)
    case wavy(Color)
  }

  var fill: Color?
  var line: Line?
}

/// SwiftUI has no rounded background or wavy line for a run inside a `Text`, so this draws them.
struct WordMarks: TextRenderer {
  /// Bottom only: side padding makes SwiftUI lay the text out wider than it measured it, so a line
  /// near the edge would wrap late.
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

  /// A word drawn partly in a fallback font comes as several runs.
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
