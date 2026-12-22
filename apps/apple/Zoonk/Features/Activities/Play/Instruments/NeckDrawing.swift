import SwiftUI

struct NeckDrawing: View {
  private struct Barre {
    let finger: Int
    let fret: Int
    let low: Int
    let high: Int
  }

  let strings: [PlayDrawing.OpenString]
  let hasFrets: Bool
  let isFlipped: Bool
  let hint: Int?
  let position: PlayPosition
  /// Everything the part plays.
  let positions: [PlayPosition]

  var body: some View {
    let layout = NeckLayout(
      strings: strings.count, hasFrets: hasFrets, isFlipped: isFlipped, positions: positions)
    let presses = NeckLayout.presses(of: position, strings: strings.count)

    InstrumentDrawing(height: layout.height) { pen in
      board(layout, &pen)
      drawStrings(layout, presses, &pen)
      drawFingers(layout, presses, &pen)
    }
  }

  private func board(_ layout: NeckLayout, _ pen: inout InstrumentPen) {
    let faint = InstrumentPen.ink.opacity(0.15)

    for x in layout.guides {
      pen.line(
        from: CGPoint(x: x, y: layout.top), to: CGPoint(x: x, y: layout.bottom),
        width: hasFrets ? 3 : 4, color: faint, cap: hasFrets ? .butt : .round,
        dash: hasFrets ? [] : [1, 9])
    }

    let isAtNut = layout.firstFret == 1
    pen.line(
      from: CGPoint(x: layout.nutX, y: layout.top), to: CGPoint(x: layout.nutX, y: layout.bottom),
      width: isAtNut ? 7 : 3, color: isAtNut ? InstrumentPen.ink.opacity(0.7) : faint, cap: .square)

    if !isAtNut {
      pen.text(
        String(layout.firstFret), at: CGPoint(x: layout.x(layout.firstFret), y: layout.height - 11),
        size: 16, color: .mutedForeground)
    }
  }

  /// Low strings are the thick ones, which says which way round the neck is drawn.
  private static func thickness(_ midi: Int) -> Double {
    let share = Double(76 - midi) / Double(76 - 28)
    return 1.25 + min(max(share, 0), 1) * (4.5 - 1.25)
  }

  private func drawStrings(
    _ layout: NeckLayout, _ presses: [PlayPosition.StringPress?], _ pen: inout InstrumentPen
  ) {
    let isChord = presses.count { $0 != nil } > 1

    for (index, string) in strings.enumerated() {
      let press = presses[index]
      let y = layout.y(index)
      pen.line(
        from: CGPoint(x: layout.nutX, y: y), to: CGPoint(x: layout.endX, y: y),
        width: Self.thickness(string.midi),
        color: press != nil && !isChord ? InstrumentPen.ink : .mutedForeground.opacity(0.6))
      pen.text(
        MusicLabels.stringName(string.written), at: CGPoint(x: layout.labelX, y: y), size: 16,
        color: press == nil ? .mutedForeground : InstrumentPen.ink)
      openMark(press, isChord: isChord, at: CGPoint(x: layout.openX, y: y), &pen)
    }
  }

  /// What the string does at the nut: rings open, or isn't played.
  private func openMark(
    _ press: PlayPosition.StringPress?, isChord: Bool, at point: CGPoint, _ pen: inout InstrumentPen
  ) {
    if let press {
      guard press.fret == 0 else { return }
      let radius = isChord ? 11.0 : 15
      pen.context.stroke(
        pen.circle(point, radius: radius), with: .color(InstrumentPen.ink),
        lineWidth: isChord ? 3 : 6)
      if press.midi == hint { pen.hint(at: point, radius: radius) }
    } else if isChord {
      for direction in [-6.0, 6] {
        pen.line(
          from: CGPoint(x: point.x - 6, y: point.y - direction),
          to: CGPoint(x: point.x + 6, y: point.y + direction), width: 3, color: .mutedForeground,
          cap: .round)
      }
    }
  }

  /// One finger across several strings.
  private static func barres(_ presses: [PlayPosition.StringPress?]) -> [Barre] {
    Set(presses.compactMap { $0?.finger }).compactMap { finger in
      let under = presses.indices.filter { presses[$0]?.finger == finger }
      guard under.count > 1, let low = under.first, let high = under.last,
        let fret = presses[low]?.fret
      else { return nil }
      return Barre(finger: finger, fret: fret, low: low, high: high)
    }
  }

  private func drawFingers(
    _ layout: NeckLayout, _ presses: [PlayPosition.StringPress?], _ pen: inout InstrumentPen
  ) {
    let barres = Self.barres(presses)

    for barre in barres {
      let x = layout.x(barre.fret)
      let low = layout.y(barre.low)
      let high = layout.y(barre.high)
      pen.line(from: CGPoint(x: x, y: low), to: CGPoint(x: x, y: high), width: 38, cap: .round)
      pen.finger(barre.finger, at: CGPoint(x: x, y: (low + high) / 2))
    }

    for (index, press) in presses.enumerated() {
      guard let press, press.fret > 0 else { continue }
      let point = CGPoint(x: layout.x(press.fret), y: layout.y(index))

      if !barres.contains(where: { $0.finger == press.finger }) {
        pen.finger(press.finger, at: point, isHinted: press.midi == hint)
      } else if press.midi == hint {
        pen.hint(at: point, radius: 19)
      }
    }
  }
}

/// Where everything on a neck sits. It holds every shape of the part, so it stays still while the
/// hand moves.
struct NeckLayout {
  private static let nut = 72.0
  private static let end = InstrumentDrawing.width - 2
  private static let edge = 26.0
  private static let fewestFrets = 4
  /// The nut stays in sight up to here, since a beginner counts frets from it.
  private static let fretsFromNut = 7
  /// Where a teacher sticks the first tapes: a whole step, two, a fourth and a fifth above the
  /// open string.
  private static let tapes = [2, 4, 5, 7]

  let bottom: Double
  let firstFret: Int
  let guides: [Double]
  let height: Double
  let top = Self.edge
  private let farthest: Int
  private let fretWidth: Double
  private let gap: Double
  private let hasFrets: Bool
  private let isFlipped: Bool
  private let strings: Int

  init(strings: Int, hasFrets: Bool, isFlipped: Bool, positions: [PlayPosition]) {
    let frets = positions.flatMap { Self.presses(of: $0, strings: strings) }
      .compactMap { $0?.fret }.filter { $0 > 0 }
    let highest = max(Self.fewestFrets, frets.max() ?? 0)
    // Four frets hold most shapes; the window moves up only for a part that needs it.
    let first =
      highest <= Self.fretsFromNut
      ? 1 : min(frets.min() ?? highest, highest - Self.fewestFrets + 1)
    let count = highest - first + 1
    let farthest = max(5, frets.max() ?? 0)

    self.strings = strings
    self.hasFrets = hasFrets
    self.isFlipped = isFlipped
    self.farthest = farthest
    gap = strings > 5 ? 46 : 58
    bottom = Self.edge + Double(strings - 1) * gap
    firstFret = hasFrets ? first : 1
    height = bottom + Self.edge + (hasFrets && first > 1 ? 22 : 0)
    let fretWidth = (Self.end - Self.nut) / Double(count)
    self.fretWidth = fretWidth

    let flat =
      hasFrets
      ? (1...count).map { Self.nut + Double($0) * fretWidth }
      : Self.tapes.filter { $0 <= farthest }.map { Self.reach($0, farthest: farthest) }
    guides = flat.map { isFlipped ? InstrumentDrawing.width - $0 : $0 }
  }

  static func presses(of position: PlayPosition, strings: Int) -> [PlayPosition.StringPress?] {
    switch position {
    case .frets(let presses): presses
    case .string(let index, let press): (0..<strings).map { $0 == index ? press : nil }
    default: Array(repeating: nil, count: strings)
    }
  }

  /// Without frets a finger lands on the exact spot, and the spots get closer up the string.
  private static func reach(_ semitones: Int, farthest: Int) -> Double {
    func share(_ semitones: Double) -> Double { 1 - pow(2, -semitones / 12) }
    return nut + share(Double(semitones)) / share(Double(farthest) + 0.7) * (end - nut)
  }

  private func flip(_ x: Double) -> Double {
    isFlipped ? InstrumentDrawing.width - x : x
  }

  var labelX: Double { flip(15) }
  var openX: Double { flip(48) }
  var nutX: Double { flip(Self.nut) }
  var endX: Double { flip(Self.end) }

  func x(_ fret: Int) -> Double {
    flip(
      hasFrets
        ? Self.nut + (Double(fret - firstFret) + 0.5) * fretWidth
        : Self.reach(fret, farthest: farthest))
  }

  func y(_ string: Int) -> Double {
    Self.edge + Double(strings - 1 - string) * gap
  }
}
