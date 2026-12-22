import SwiftUI

/// The public site's blue field, drawn natively: its gradient under the lesson canvas's dots.
struct UpdatePosterField: View {
  private static let dotStep = 18.0
  private static let dotRadius = 1.1

  var body: some View {
    Canvas { context, size in
      let center = CGPoint(x: size.width / 2, y: size.height / 2)
      // CSS's 145deg: the line runs through the center and ends level with the far corners.
      let angle = 145.0 * .pi / 180
      let direction = CGVector(dx: sin(angle), dy: -cos(angle))
      let reach = (abs(size.width * direction.dx) + abs(size.height * direction.dy)) / 2

      context.fill(
        Path(CGRect(origin: .zero, size: size)),
        with: .linearGradient(
          Gradient(colors: [Color(.posterStart), Color(.posterMiddle), Color(.posterEnd)]),
          startPoint: CGPoint(
            x: center.x - direction.dx * reach, y: center.y - direction.dy * reach),
          endPoint: CGPoint(
            x: center.x + direction.dx * reach, y: center.y + direction.dy * reach)))

      let columns = Int(center.x / Self.dotStep)
      let rows = Int(center.y / Self.dotStep)

      for row in -rows...rows {
        let y = center.y + Double(row) * Self.dotStep
        var dots = Path()

        for column in -columns...columns {
          let x = center.x + Double(column) * Self.dotStep
          dots.addEllipse(
            in: CGRect(
              x: x - Self.dotRadius, y: y - Self.dotRadius, width: 2 * Self.dotRadius,
              height: 2 * Self.dotRadius))
        }

        context.fill(
          dots, with: .color(Color(.posterText).opacity(Self.dotOpacity(at: y / size.height))))
      }
    }
    .accessibilityHidden(true)
  }

  /// The dots fade out toward the top, where the title is, and toward the bottom.
  private static func dotOpacity(at place: Double) -> Double {
    let shown = place < 0.42 ? (place - 0.04) / 0.38 : (0.96 - place) / 0.54
    return 0.15 * min(max(shown, 0), 1)
  }
}

/// The title's halves as the translation orders them, the marked one in the accent color. Each half
/// starts a line of its own.
struct UpdatePosterTitle: Equatable {
  struct Half: Equatable {
    var words: [String]
    var isAccent: Bool
  }

  struct Line: Equatable {
    var text: String
    var isAccent: Bool
  }

  let halves: [Half]

  /// `<em>` marks the colored half, as in the public site's headlines.
  init(_ marked: String) {
    var halves: [Half] = []

    for (index, opened) in marked.components(separatedBy: "<em>").enumerated() {
      let parts = opened.components(separatedBy: "</em>")

      for (place, part) in parts.enumerated() {
        let words = Self.unbrokenWords(part)
        guard !words.isEmpty else { continue }
        halves.append(Half(words: words, isAccent: index > 0 && place == 0))
      }
    }

    self.halves = halves
  }

  /// What a line holds whole: a word, with a one- or two-letter word before it ("à jour"), which
  /// never ends a line.
  private static func unbrokenWords(_ text: String) -> [String] {
    text.split(separator: " ").reduce(into: []) { words, word in
      if let last = words.last, last.split(separator: " ").last.map({ $0.count <= 2 }) == true {
        words[words.count - 1] = "\(last) \(word)"
      } else {
        words.append(String(word))
      }
    }
  }

  var spoken: String {
    halves.flatMap(\.words).joined(separator: " ")
  }

  /// Fills each line with whole words; `width` measures text set at 1 point.
  func lines(within room: Double, width: (String) -> Double) -> [Line] {
    halves.flatMap { half in
      var lines: [String] = []

      for word in half.words {
        if let last = lines.last, width("\(last) \(word)") <= room {
          lines[lines.count - 1] = "\(last) \(word)"
        } else {
          lines.append(word)
        }
      }

      return lines.map { Line(text: $0, isAccent: half.isAccent) }
    }
  }

  /// As large as the screen has room for: one line a half while that stays large enough to read at
  /// the learner's text size, else wrapped between words.
  func size(room: Double, height: Double, textScale: Double, width: (String) -> Double) -> Double {
    let base = min(room * 0.15, 104)
    let wanted = max(base, min(base * textScale, 74))
    let whole = halves.map { width($0.words.joined(separator: " ")) }.max() ?? 0
    let word = halves.flatMap(\.words).map(width).max() ?? 0
    guard whole > 0, word > 0 else { return wanted }

    let fitsWhole = room / whole
    var size = min(wanted, fitsWhole >= min(40 * textScale, wanted) ? fitsWhole : room / word)

    while size > 20, self.height(at: size, room: room, width: width) > height {
      size -= 1
    }

    return size
  }

  func height(at size: Double, room: Double, width: (String) -> Double) -> Double {
    Double(lines(within: room / size, width: width).count) * size * TypeStyle.posterLineHeight
  }
}

/// Where the title, the buddy and the button stand, inside the safe area. The button is always
/// whole; the title shrinks before the buddy loses its room.
struct UpdatePosterLayout: Equatable {
  var title: CGRect
  var titleSize: Double
  var centersTitle: Bool
  var buddy: CGRect
  var button: CGRect
  var buttonTextSize: Double

  /// The share of the buddy that's its shadow, hidden behind the button it stands on.
  private static let standing = 0.052

  init(
    size: CGSize, insets: EdgeInsets, hinge: ClosedRange<CGFloat>?, title: UpdatePosterTitle,
    textScale: Double, buttonTextScale: Double, buddy: CGSize, titleWidth: (String) -> Double,
    buttonWidth: Double
  ) {
    // A window that opens or resizes measures nothing for a frame.
    let size = CGSize(width: max(size.width, 160), height: max(size.height, 160))
    let window = CGSize(
      width: size.width + insets.leading + insets.trailing,
      height: size.height + insets.top + insets.bottom)
    let isLarge = min(window.width, window.height) >= 600
    let isBeside = hinge != nil || window.width > window.height * 1.1
    let column: ClosedRange<Double>
    let side: ClosedRange<Double>

    if let hinge {
      column = 24...max(24, hinge.lowerBound - 24)
      side = (hinge.upperBound + 24)...max(hinge.upperBound + 24, size.width - 24)
    } else if isBeside {
      let margin = max(20, window.width * 0.06 - insets.leading)
      column = margin...(margin + window.width * 0.44)
      side = (size.width - margin - window.width * 0.36)...(size.width - margin)
    } else {
      let margin = isLarge ? 40.0 : 20.0
      column = margin...(size.width - (isLarge ? 40 : 12))
      side = 16...(size.width - 16)
    }

    let buttonSpan = min(side.upperBound - side.lowerBound, 460)
    let center = (side.lowerBound + side.upperBound) / 2
    buttonTextSize = min(
      (isLarge ? 20 : 18) * buttonTextScale, 49, (buttonSpan - 32) / max(buttonWidth, 0.01))
    let buttonHeight = max(isLarge ? 60 : 56, buttonTextSize * 1.3 + 16)
    let foot = isLarge ? window.height * (isBeside ? 0.13 : 0.08) : 24
    button = CGRect(
      x: center - buttonSpan / 2,
      y: size.height - max(6, foot - insets.bottom) - buttonHeight, width: buttonSpan,
      height: buttonHeight)

    let room = column.upperBound - column.lowerBound
    let top = isBeside ? 16 : isLarge ? 86 : min(25, size.height * 0.03)
    let titleRoom =
      isBeside
      ? size.height - 2 * top : button.minY - top - max(48, min(150, size.height * 0.24))
    titleSize = title.size(
      room: room, height: titleRoom, textScale: textScale, width: titleWidth)
    let titleHeight = title.height(at: titleSize, room: room, width: titleWidth)
    self.title = CGRect(
      x: column.lowerBound, y: isBeside ? (size.height - titleHeight) / 2 : top, width: room,
      height: titleHeight)
    centersTitle = isLarge && !isBeside

    let ceiling = isBeside ? 0 : self.title.maxY
    let sides = isBeside ? 2 * min(center - column.upperBound, size.width - center) : size.width
    let shape = buddy.width / buddy.height
    let tall = max(
      0,
      min(
        (button.minY - ceiling) * (isBeside && !isLarge ? 0.94 : 0.84), 620,
        (sides - (isBeside ? 0 : 72)) / shape, isBeside ? .infinity : size.width * 1.12))
    self.buddy = CGRect(
      x: center - tall * shape / 2, y: button.minY - tall * (1 - Self.standing),
      width: tall * shape, height: tall)
  }
}

/// The site's button on a color field: white with dark words in light and dark.
struct UpdatePosterButtonStyle: ButtonStyle {
  let textSize: Double

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.isBusy) private var isBusy

  func makeBody(configuration: Configuration) -> some View {
    let isPressed = configuration.isPressed && !isBusy

    configuration.label
      .typeStyle(.posterButton(textSize))
      .dynamicTypeSize(.large)
      .lineLimit(1)
      .foregroundStyle(Color(.posterActionText))
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(
        Color(.posterAction),
        in: RoundedRectangle(cornerRadius: Radius.xxl, style: .continuous)
      )
      .contentShape(Rectangle())
      .opacity(isPressed && reduceMotion ? 0.8 : 1)
      .scaleEffect(isPressed && !reduceMotion ? 0.97 : 1)
      .animation(.easeOut(duration: 0.15), value: isPressed)
  }
}
