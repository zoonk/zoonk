import SwiftUI

extension [PlayDrawing.OpenString] {
  /// How thick to draw each string, wide enough apart to tell from across a table. A lower string
  /// is a thicker one, wherever it lies: a ukulele's thickest is its third.
  var widths: [Double] {
    let highest = map(\.midi).max() ?? 0
    let span = Swift.max(1, highest - (map(\.midi).min() ?? 0))
    return map { 2 + Double(highest - $0.midi) / Double(span) * 10 }
  }
}

struct NeckDrawing: View {
  private struct Barre {
    let finger: Int
    let fret: Int
    let low: Int
    let high: Int
    let isLit: Bool
  }

  private static let barreWidth = 38.0
  /// Stops short of the string's name.
  private static let openLight = 25.0

  let strings: [PlayDrawing.OpenString]
  let hasFrets: Bool
  let isFlipped: Bool
  let hint: PlayHint?
  let position: PlayPosition
  /// Everything the part plays.
  let positions: [PlayPosition]

  var body: some View {
    let layout = NeckLayout(
      strings: strings.count, hasFrets: hasFrets, isFlipped: isFlipped, positions: positions)
    let presses = NeckLayout.presses(of: position, strings: strings.count)
    let widths = strings.widths
    let barres = barres(presses)

    InstrumentDrawing(height: layout.height, isLit: hint != nil) { pen in
      board(layout, &pen)
      drawLight(layout, presses, barres, widths, pen)
      drawStrings(layout, presses, widths, &pen)
      drawFingers(layout, presses, barres, &pen)
    }
  }

  private func isLit(_ press: PlayPosition.StringPress?) -> Bool {
    press.map { hint?.points(at: $0.midi) == true } ?? false
  }

  private static func isChord(_ presses: [PlayPosition.StringPress?]) -> Bool {
    presses.count { $0 != nil } > 1
  }

  private static func openRing(isChord: Bool) -> (radius: Double, width: Double) {
    isChord ? (11, 3) : (15, 6)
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

  /// What help lights up: each place to press or leave open, a barre whole, and for a lone note its
  /// string too.
  private func drawLight(
    _ layout: NeckLayout, _ presses: [PlayPosition.StringPress?], _ barres: [Barre],
    _ widths: [Double], _ pen: InstrumentPen
  ) {
    let isChord = Self.isChord(presses)

    for barre in barres where barre.isLit {
      pen.light(around: bar(barre, on: layout))
    }

    for (index, press) in presses.enumerated() {
      guard let press, isLit(press) else { continue }
      let y = layout.y(index)

      if !isChord {
        let height = widths[index] + InstrumentPen.lightRoom
        pen.light(
          Path(
            CGRect(
              x: min(layout.nutX, layout.endX), y: y - height / 2,
              width: abs(layout.endX - layout.nutX), height: height)))
      }

      if press.fret == 0 {
        pen.light(at: CGPoint(x: layout.openX, y: y), radius: Self.openLight, room: 0)
      } else if !barres.contains(where: { $0.finger == press.finger }) {
        pen.light(at: CGPoint(x: layout.x(press.fret), y: y))
      }
    }
  }

  private func drawStrings(
    _ layout: NeckLayout, _ presses: [PlayPosition.StringPress?], _ widths: [Double],
    _ pen: inout InstrumentPen
  ) {
    let isChord = Self.isChord(presses)

    for (index, string) in strings.enumerated() {
      let press = presses[index]
      let y = layout.y(index)
      pen.line(
        from: CGPoint(x: layout.nutX, y: y), to: CGPoint(x: layout.endX, y: y),
        width: widths[index],
        color: press != nil && !isChord
          ? InstrumentPen.ink(isLit: isLit(press)) : .mutedForeground.opacity(0.6))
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
      let ring = Self.openRing(isChord: isChord)
      pen.context.stroke(
        pen.circle(point, radius: ring.radius),
        with: .color(InstrumentPen.ink(isLit: isLit(press))), lineWidth: ring.width)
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
  private func barres(_ presses: [PlayPosition.StringPress?]) -> [Barre] {
    Set(presses.compactMap { $0?.finger }).compactMap { finger in
      let under = presses.indices.filter { presses[$0]?.finger == finger }
      guard under.count > 1, let low = under.first, let high = under.last,
        let fret = presses[low]?.fret
      else { return nil }
      return Barre(
        finger: finger, fret: fret, low: low, high: high,
        isLit: under.contains { isLit(presses[$0]) })
    }
  }

  private func bar(_ barre: Barre, on layout: NeckLayout) -> CGRect {
    let x = layout.x(barre.fret)
    let (low, high) = (layout.y(barre.low), layout.y(barre.high))
    return CGRect(x: x, y: high, width: 0, height: low - high)
      .insetBy(dx: -Self.barreWidth / 2, dy: -Self.barreWidth / 2)
  }

  private func drawFingers(
    _ layout: NeckLayout, _ presses: [PlayPosition.StringPress?], _ barres: [Barre],
    _ pen: inout InstrumentPen
  ) {
    for barre in barres {
      let bar = bar(barre, on: layout)
      let ink = InstrumentPen.ink(isLit: barre.isLit)
      pen.context.fill(
        Path(roundedRect: bar, cornerRadius: Self.barreWidth / 2), with: .color(ink))
      pen.finger(
        barre.finger, at: CGPoint(x: bar.midX, y: bar.midY), ink: ink,
        paper: InstrumentPen.paper(isLit: barre.isLit))
    }

    for (index, press) in presses.enumerated() {
      guard let press, press.fret > 0, !barres.contains(where: { $0.finger == press.finger })
      else { continue }
      let isLit = isLit(press)
      pen.finger(
        press.finger, at: CGPoint(x: layout.x(press.fret), y: layout.y(index)),
        ink: InstrumentPen.ink(isLit: isLit), paper: InstrumentPen.paper(isLit: isLit))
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
