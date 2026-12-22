import SwiftUI

/// A drawing in main's own units, scaled to its column or to the height left in it. Every one is
/// 360 wide, so a mark or a number is one size whichever instrument it's on.
struct InstrumentDrawing: View {
  nonisolated static let width = 360.0
  /// Room for a ring around a mark at the edge.
  private static let overflow = 10.0

  var width = Self.width
  let height: Double
  let draw: (inout InstrumentPen) -> Void

  @Environment(\.legibilityWeight) private var legibility

  var body: some View {
    Color.clear
      .aspectRatio(width / height, contentMode: .fit)
      .overlay {
        Canvas { context, size in
          let scale = (size.width - Self.overflow * 2) / width
          context.translateBy(x: Self.overflow, y: Self.overflow)
          context.scaleBy(x: scale, y: scale)
          var pen = InstrumentPen(context: context, legibility: legibility)
          draw(&pen)
        }
        .padding(-Self.overflow)
      }
      .accessibilityHidden(true)
  }
}

struct InstrumentPen {
  private static let markRadius = 19.0
  private static let hintGap = 6.0

  var context: GraphicsContext
  let legibility: LegibilityWeight?

  static let ink = Color(.foreground)

  func line(
    from: CGPoint, to: CGPoint, width: Double, color: Color = ink, cap: CGLineCap = .butt,
    dash: [CGFloat] = []
  ) {
    var path = Path()
    path.move(to: from)
    path.addLine(to: to)
    context.stroke(
      path, with: .color(color), style: StrokeStyle(lineWidth: width, lineCap: cap, dash: dash))
  }

  func text(
    _ text: String, at point: CGPoint, size: Double, weight: Font.Weight = .medium,
    color: Color = ink, anchor: UnitPoint = .center
  ) {
    let words = Text(note: text, points: size, weight: weight, legibility: legibility)
      .foregroundStyle(color)
    context.draw(words, at: point, anchor: anchor)
  }

  func circle(_ center: CGPoint, radius: Double) -> Path {
    Path(
      ellipseIn: CGRect(
        x: center.x - radius, y: center.y - radius, width: radius * 2, height: radius * 2))
  }

  /// A finger down, with its number.
  func finger(
    _ finger: Int?, at point: CGPoint, radius: Double = markRadius, isHinted: Bool = false,
    ink: Color = ink, paper: Color = Color(.background)
  ) {
    context.fill(circle(point, radius: radius), with: .color(ink))

    if let finger {
      text(String(finger), at: point, size: 21, weight: .semibold, color: paper)
    }

    if isHinted {
      hint(at: point, radius: radius)
    }
  }

  /// Rings what help points at.
  func hint(at point: CGPoint, radius: Double) {
    context.stroke(
      circle(point, radius: radius + Self.hintGap), with: .color(.warning), lineWidth: 5)
  }
}

/// Where the hands go, on the instrument itself. A singer's is the line they sing on, drawn by the
/// set.
struct InstrumentPosition: View {
  @Environment(\.isLeftHanded) private var isLeftHanded

  let drawing: PlayDrawing
  let position: PlayPosition
  /// Everything the part plays, so the drawing stays still while the hands move.
  var positions: [PlayPosition] = []
  /// The sound help points at.
  var hint: Int?

  var body: some View {
    let played = positions.isEmpty ? [position] : positions

    switch (drawing, position) {
    case (.frets(let strings), _):
      NeckDrawing(
        strings: strings, hasFrets: true, isFlipped: isLeftHanded, hint: hint, position: position,
        positions: played)
    case (.string(let strings), _):
      NeckDrawing(
        strings: strings, hasFrets: false, isFlipped: isLeftHanded, hint: hint, position: position,
        positions: played)
    case (.keys, .keys(let keys)):
      KeysDrawing(
        hint: hint, keys: keys,
        played: played.flatMap { position -> [Int] in
          if case .keys(let keys) = position { keys.map(\.midi) } else { [] }
        })
    case (.valves(let valves), .valves(let pressed, let partial)):
      ValvesDrawing(valves: valves, pressed: pressed, partial: partial)
    case (.slide(let positions), .slide(let position, let partial)):
      SlideDrawing(positions: positions, position: position, partial: partial)
    case (.holes(let holes), .holes(let closed)):
      HolesDrawing(holes: holes, closed: closed)
    default:
      EmptyView()
    }
  }
}

extension EnvironmentValues {
  /// The learner holds instruments the other way around.
  @Entry fileprivate var isLeftHanded = false
}

extension View {
  /// Draws every neck inside the way the learner holds it, as their profile says.
  func followsLeftHanded() -> some View {
    modifier(FollowsLeftHanded())
  }
}

private struct FollowsLeftHanded: ViewModifier {
  @Environment(SettingsStore.self) private var settings: SettingsStore?

  func body(content: Content) -> some View {
    content
      .environment(\.isLeftHanded, settings?.preferences.value?.leftHanded ?? false)
      .loads(settings.map { [$0.preferences] } ?? [], refreshable: false)
  }
}
