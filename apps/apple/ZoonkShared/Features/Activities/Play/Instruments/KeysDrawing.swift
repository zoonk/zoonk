import SwiftUI

struct KeysDrawing: View {
  private static let whiteHeight = 190.0
  private static let blackHeight = 112.0
  private static let height = 226.0
  private static let fewestWhites = 8
  private static let middleC = 60
  /// A key keeps its own shade in the dark, so the mark on it takes the key's opposite.
  private static let ivory = Color.white
  private static let ebony = Color(white: 0.15)

  @Environment(\.colorScheme) private var colorScheme

  let hint: PlayHint?
  let keys: [PlayPosition.Key]
  /// Everything the part plays, so the keyboard stays still while the hands move.
  let played: [Int]

  var body: some View {
    let whites = Self.whites(holding: played.isEmpty ? keys.map(\.midi) : played)
    let width = InstrumentDrawing.width / Double(whites.count)

    InstrumentDrawing(height: Self.height, isLit: hint != nil) { pen in
      drawWhites(whites, width: width, &pen)
      drawBlacks(whites, width: width, &pen)
      drawMarks(whites, width: width, &pen)
    }
  }

  private static func isWhite(_ midi: Int) -> Bool { !MusicNotes.isBlackKey(midi) }

  /// From a C or an F, which start the two groups of keys a learner can find by looking.
  private static func whites(holding played: [Int]) -> [Int] {
    var from = played.min() ?? middleC
    while ![0, 5].contains(MusicNotes.mod(from, 12)) { from -= 1 }

    var to = played.max() ?? from
    while !isWhite(to) || (from...to).count(where: isWhite) < fewestWhites { to += 1 }
    return (from...to).filter(isWhite)
  }

  private func isLit(_ midi: Int) -> Bool {
    keys.contains { $0.midi == midi } && hint?.points(at: midi) == true
  }

  private func x(_ midi: Int, _ whites: [Int], width: Double) -> Double {
    let before = Double(whites.count { $0 <= midi })
    return Self.isWhite(midi) ? before * width - width / 2 : before * width
  }

  private func drawWhites(_ whites: [Int], width: Double, _ pen: inout InstrumentPen) {
    let isDark = colorScheme == .dark

    for (index, midi) in whites.enumerated() {
      let key = Path(
        roundedRect: CGRect(x: Double(index) * width, y: 1, width: width, height: Self.whiteHeight),
        cornerRadius: 6)
      pen.context.fill(key, with: .color(isDark ? Color(white: 0.9) : Self.ivory))
      pen.context.stroke(key, with: .color(Color(white: isDark ? 0.45 : 0.63)), lineWidth: 1.5)
      if isLit(midi) { pen.light(key) }

      let center = x(midi, whites, width: width)

      if midi % 12 == 0, !keys.contains(where: { $0.midi == midi }) {
        pen.text(
          MusicLabels.display(MusicNotes.midiToNote(midi)),
          at: CGPoint(x: center, y: Self.whiteHeight - 27), size: 14, color: Color(white: 0.32))
      }

      if midi == Self.middleC {
        pen.context.fill(
          pen.circle(CGPoint(x: center, y: Self.whiteHeight - 8), radius: 4),
          with: .color(Color(white: 0.45)))
      }
    }
  }

  private func drawBlacks(_ whites: [Int], width: Double, _ pen: inout InstrumentPen) {
    guard let first = whites.first, let last = whites.last else { return }
    let blackWidth = width * 0.62

    for midi in first..<last where !Self.isWhite(midi) {
      let left = x(midi, whites, width: width) - blackWidth / 2
      let key = Path(
        roundedRect: CGRect(x: left, y: 1, width: blackWidth, height: Self.blackHeight),
        cornerRadius: 4)
      pen.context.fill(key, with: .color(Self.ebony))
      if isLit(midi) { pen.light(key) }
    }
  }

  private func drawMarks(_ whites: [Int], width: Double, _ pen: inout InstrumentPen) {
    for key in keys {
      let isWhite = Self.isWhite(key.midi)
      let keyWidth = isWhite ? width : width * 0.62
      // Clear of middle C's dot.
      let y = isWhite ? Self.whiteHeight - 35 : Self.blackHeight - 30
      pen.finger(
        key.finger, at: CGPoint(x: x(key.midi, whites, width: width), y: y),
        radius: min(InstrumentPen.markRadius, keyWidth / 2 - 2),
        ink: isWhite ? .black : .white, paper: isWhite ? .white : Self.ebony)
    }

    if keys.contains(where: { $0.hand == .left }) {
      pen.text(
        String(
          localized: "Left hand", table: "ActivitiesPlay",
          comment: "Under the piano's keys: the hand that plays them."),
        at: CGPoint(x: 0, y: Self.height - 14), size: 16, anchor: .leading)
    }

    if keys.contains(where: { $0.hand == .right }) {
      pen.text(
        String(
          localized: "Right hand", table: "ActivitiesPlay",
          comment: "Under the piano's keys: the hand that plays them."),
        at: CGPoint(x: InstrumentDrawing.width, y: Self.height - 14), size: 16, anchor: .trailing)
    }
  }
}
