import SwiftUI

/// A drawing in main's own units, scaled to its column or to the height left in it. Every one is
/// 360 wide, so a mark or a number is one size whichever instrument it's on.
struct InstrumentDrawing: View {
  nonisolated static let width = 360.0

  var width = Self.width
  let height: Double
  /// Help lights up a place in it.
  var isLit = false
  let draw: (inout InstrumentPen) -> Void

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    if isLit, !reduceMotion {
      PhaseAnimator([1.0, 0.5]) { light in
        InstrumentCanvas(width: width, height: height, light: light, draw: draw)
      } animation: { _ in
        .easeInOut(duration: 1)
      }
    } else {
      InstrumentCanvas(width: width, height: height, light: 1, draw: draw)
    }
  }
}

private struct InstrumentCanvas: View, @MainActor Animatable {
  /// Room for the light around a mark at the edge, however large it's drawn.
  private static let overflow = 28.0

  let width: Double
  let height: Double
  var light: Double
  let draw: (inout InstrumentPen) -> Void

  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.legibilityWeight) private var legibility

  var animatableData: Double {
    get { light }
    set { light = newValue }
  }

  var body: some View {
    Color.clear
      .aspectRatio(width / height, contentMode: .fit)
      .overlay {
        Canvas { context, size in
          let scale = (size.width - Self.overflow * 2) / width
          context.translateBy(x: Self.overflow, y: Self.overflow)
          context.scaleBy(x: scale, y: scale)
          var pen = InstrumentPen(
            context: context, contrast: contrast, legibility: legibility, light: light)
          draw(&pen)
        }
        .padding(-Self.overflow)
      }
      .accessibilityHidden(true)
  }
}

struct InstrumentPen {
  static let markRadius = 19.0
  static let lightRoom = 14.0

  var context: GraphicsContext
  let contrast: ColorSchemeContrast
  let legibility: LegibilityWeight?
  /// How strong the light on a place is, as it pulses.
  let light: Double

  static let ink = Color(.foreground)

  /// A mark on a lit place stays dark in the dark too.
  static func ink(isLit: Bool) -> Color { isLit ? .black : ink }
  static func paper(isLit: Bool) -> Color { isLit ? .white : Color(.background) }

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
    let words = Text(withSigns: text)
      .font(TypeStyle.drawn(size, weight, legibility: legibility))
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
    _ finger: Int?, at point: CGPoint, radius: Double = markRadius, ink: Color = ink,
    paper: Color = Color(.background)
  ) {
    context.fill(circle(point, radius: radius), with: .color(ink))

    if let finger {
      text(String(finger), at: point, size: 21, weight: .semibold, color: paper)
    }
  }

  /// What help lights up a place with. The role darkens with more contrast, and the marks on it are
  /// dark, so there it stays pale and has an outline.
  static func light(_ contrast: ColorSchemeContrast) -> Color {
    contrast == .increased ? Color(red: 1, green: 0.82, blue: 0.19) : .warning
  }

  /// Lights up a place to play. Every light goes under every mark, so none covers another's.
  func light(_ place: Path) {
    context.fill(place, with: .color(Self.light(contrast).opacity(light)))

    if contrast == .increased {
      context.stroke(
        place, with: .color(Color(red: 0.59, green: 0.24, blue: 0).opacity(light)), lineWidth: 3)
    }
  }

  func light(at point: CGPoint, radius: Double = markRadius, room: Double = lightRoom) {
    light(circle(point, radius: radius + room))
  }

  func light(around bar: CGRect, room: Double = lightRoom) {
    light(Path(roundedRect: bar.insetBy(dx: -room, dy: -room), cornerRadius: room))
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
  /// Set once help lights up the place to play.
  var hint: PlayHint?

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
      ValvesDrawing(valves: valves, pressed: pressed, partial: partial, isLit: hint != nil)
    case (.slide(let positions), .slide(let position, let partial)):
      SlideDrawing(
        positions: positions, position: position, partial: partial, isLit: hint != nil)
    case (.holes(let holes), .holes(let closed)):
      HolesDrawing(holes: holes, closed: closed, isLit: hint != nil)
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
