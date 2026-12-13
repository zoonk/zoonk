import SwiftUI

private let mirror = CGAffineTransform(a: -1, b: 0, c: 0, d: 1, tx: 120, ty: 0)

private let gold = Gradient(art: (0xffe7a3, 0, 1), (0xf2b53c, 0.5, 1), (0xb87412, 1, 1))

/// The ink frames' color on the buddy's face, which is always light.
let glassesInk = Color(art: 0x221b52)

/// Every pair in the catalog by its API key, in catalog order, so the art can draw a pair the
/// generated client doesn't list yet.
enum GlassesPair: String, CaseIterable, Sendable {
  case round, star, aviator, catEye, retro, monocle
  case diamond, heart, shutter, halfMoon, goggles, hexagon, flipUp

  init(_ glasses: BuddyGlasses) {
    self = GlassesPair(rawValue: glasses.rawValue) ?? .round
  }

  /// The middle of what the pair draws alone: main's `GLASSES_MIDDLE`. The monocle's lens and chain
  /// sit right of the eyes, the flip-up's raised shades above them, the half-moon's lenses below.
  var inkMiddle: CGPoint {
    switch self {
    case .aviator: CGPoint(x: 60, y: 59)
    case .catEye, .star: CGPoint(x: 60, y: 57)
    case .flipUp: CGPoint(x: 60, y: 51.7)
    case .halfMoon: CGPoint(x: 60, y: 63.1)
    case .monocle: CGPoint(x: 80, y: 60.3)
    default: CGPoint(x: 60, y: 58)
    }
  }
}

/// `color` is the pair as worn. `outline` is the same paths stroked in one neutral color with no
/// lens, tint or shine, for a pair not earned yet.
enum GlassesTone: Sendable {
  case color, outline
}

/// Main's `MonocleChain`: `none` on a face alone, where a hanging chain would cross the crop.
enum MonocleChain {
  case hanging, short, none

  fileprivate var path: String? {
    switch self {
    case .hanging: "M86.5 69 C 94 80, 88 92, 74 97.5"
    case .short: "M90.5 58 C 97.5 58, 100.5 63, 100.5 70 L 100.5 78"
    case .none: nil
    }
  }

  /// Where the chain meets the lens: its side when the pair is drawn alone.
  fileprivate var stud: CGPoint {
    self == .short ? CGPoint(x: 90.5, y: 58) : CGPoint(x: 87, y: 68)
  }
}

/// Main's `BuddyGlassesFrame`: every pair in the face's 120-unit box (eyes at x 44 and 76, y 58).
struct BuddyGlassesArt {
  let pair: GlassesPair
  var tone = GlassesTone.color
  /// The ink frames' color: dark on the buddy, light for a pair alone on a dark page.
  var ink = glassesInk
  var outlineColor = Color.mutedForeground
  /// The monocle's chain hangs below the face on a whole buddy and is left off a face alone; a pair
  /// drawn alone keeps a short one falling from the lens's side, so it reads as a monocle.
  var chain = MonocleChain.hanging

  init(glasses: BuddyGlasses, chain: MonocleChain = .hanging) {
    pair = GlassesPair(glasses)
    self.chain = chain
  }

  init(
    pair: GlassesPair, tone: GlassesTone = .color, ink: Color = glassesInk,
    outlineColor: Color = .mutedForeground, chain: MonocleChain = .hanging
  ) {
    self.pair = pair
    self.tone = tone
    self.ink = ink
    self.outlineColor = outlineColor
    self.chain = chain
  }

  func draw(_ painter: ArtPainter) {
    switch pair {
    case .round: round(painter)
    case .star: star(painter)
    case .aviator: aviator(painter)
    case .catEye: catEye(painter)
    case .retro: retro(painter)
    case .monocle: monocle(painter)
    case .diamond: diamond(painter)
    case .heart: heart(painter)
    case .shutter: shutter(painter)
    case .halfMoon: halfMoon(painter)
    case .goggles: goggles(painter)
    case .hexagon: hexagon(painter)
    case .flipUp: flipUp(painter)
    }
  }

  private var outline: Bool { tone == .outline }

  /// A stroke's color, or the outline color.
  private func paint(_ hex: UInt32) -> ArtPaint {
    .color(outline ? outlineColor : Color(art: hex))
  }

  private var inkPaint: ArtPaint { .color(outline ? outlineColor : ink) }

  private func metal(_ gradient: Gradient, start: UnitPoint, end: UnitPoint) -> ArtPaint {
    outline ? .color(outlineColor) : .linear(gradient, start: start, end: end)
  }

  /// A lens's tint, left out in outline.
  private func tint(_ painter: ArtPainter, _ path: Path, _ color: Color, _ opacity: Double) {
    guard !outline else { return }
    painter.fill(path, .color(color), opacity: opacity)
  }

  private func highlight(_ painter: ArtPainter, _ paths: [String], width: CGFloat, opacity: Double)
  {
    guard !outline else { return }
    for path in paths {
      painter.stroke(svg(path), .color(.white), width: width, opacity: opacity, cap: .round)
    }
  }

  private func temples(_ painter: ArtPainter, _ paths: [String], _ paint: ArtPaint, width: CGFloat)
  {
    for path in paths {
      painter.stroke(svg(path), paint, width: width, cap: .round)
    }
  }

  private func lenses(
    _ painter: ArtPainter, _ shapes: [Path], tint color: Color, opacity: Double,
    rim: ArtPaint, width: CGFloat, join: CGLineJoin = .miter
  ) {
    for lens in shapes {
      tint(painter, lens, color, opacity)
      painter.stroke(lens, rim, width: width, join: join)
    }
  }

  private func mirrored(_ path: String) -> [Path] {
    [svg(path), svg(path).applying(mirror)]
  }

  private func round(_ painter: ArtPainter) {
    temples(painter, ["M31 55 L19 51", "M89 55 L101 51"], inkPaint, width: 3.4)
    lenses(
      painter, [ArtShape.circle(44, 58, 14), ArtShape.circle(76, 58, 14)], tint: .white,
      opacity: 0.14, rim: inkPaint, width: 3.8)
    painter.stroke(svg("M58 56.5 Q60 53 62 56.5"), inkPaint, width: 3.4, cap: .round)
    highlight(painter, ["M35 51 Q38 47 43 46", "M67 51 Q70 47 75 46"], width: 2.2, opacity: 0.75)
  }

  private static let starLeft =
    "M41.01 39.60 L48.50 48.97 L60.36 50.77 L53.76 60.79 L55.71 72.62 L44.15 69.44 L33.50 74.95 L32.95 62.97 L24.42 54.55 L35.64 50.33 Z"
  private static let starRight =
    "M78.99 39.60 L84.36 50.33 L95.58 54.55 L87.05 62.97 L86.50 74.95 L75.85 69.44 L64.29 72.62 L66.24 60.79 L59.64 50.77 L71.50 48.97 Z"

  private func star(_ painter: ArtPainter) {
    let rim = paint(0xb86b00)
    let stars = [svg(Self.starLeft), svg(Self.starRight)]

    temples(painter, ["M24.4 54.5 L18 51.5", "M95.6 54.5 L102 51.5"], rim, width: 3.4)
    lenses(
      painter, stars, tint: Color(art: 0xffd36e), opacity: 0.16, rim: rim,
      width: outline ? 3.8 : 5.4, join: .round)
    guard !outline else { return }
    for lens in stars {
      painter.stroke(lens, .color(Color(art: 0xffcf4a)), width: 3, join: .round)
    }
    for path in ["M36 50.5 L40.6 43.5", "M72 50.5 L76.6 43.5"] {
      painter.stroke(svg(path), .color(Color(art: 0xfff6d6)), width: 1.6, cap: .round)
    }
    painter.fill(Spark.path(x: 92, y: 36, size: 8), .color(.white))
  }

  private static let aviatorLens =
    "M29 50 C29 47.5, 31 46.5, 34 46.5 L55 46.5 C58.5 46.5, 59.5 49.5, 58.5 53 C56.5 62, 52 71, 42 71.5 C33 72, 28.5 64, 29 50 Z"

  private func aviator(_ painter: ArtPainter) {
    let mirrorTint = Gradient(art: (0x1b1f5e, 0, 0.82), (0x3a5bb8, 0.55, 0.55), (0x7cf5ff, 1, 0.4))
    let bar = paint(0xe0a534)

    temples(painter, ["M29.5 49.5 L19 48.5", "M90.5 49.5 L101 48.5"], paint(0xc98b1c), width: 2.4)
    for lens in mirrored(Self.aviatorLens) {
      if !outline {
        painter.fill(lens, .linear(mirrorTint, start: .top, end: .bottom))
      }
      painter.stroke(lens, metal(gold, start: .top, end: .bottom), width: 2.6, join: .round)
    }
    painter.stroke(svg("M55 46.5 L65 46.5"), bar, width: 2.6)
    painter.stroke(svg("M57.5 52.5 Q60 50.3 62.5 52.5"), bar, width: 2.2, cap: .round)
    highlight(painter, ["M33 60 L45 49", "M65 60 L77 49"], width: 2.6, opacity: 0.55)
    highlight(painter, ["M36 65 L41 60.5", "M68 65 L73 60.5"], width: 1.8, opacity: 0.4)
  }

  private static let catEyeLens =
    "M57 52 C50 46, 38 45, 26.5 43.5 C28 50, 29 56, 31.5 62 C34.5 70, 46 73, 53.5 68.5 C58.5 65, 59.5 57, 57 52 Z"

  private func catEye(_ painter: ArtPainter) {
    let rim = paint(0xff4f9a)

    temples(painter, ["M29.5 50 L19 49", "M90.5 50 L101 49"], paint(0xc42a6e), width: 3.2)
    lenses(
      painter, mirrored(Self.catEyeLens), tint: .white, opacity: 0.14, rim: rim, width: 3.8,
      join: .round)
    painter.stroke(svg("M56.5 53.5 Q60 50 63.5 53.5"), rim, width: 3.4, cap: .round)
    highlight(
      painter, ["M33 50 Q37 47.5 42 47.5", "M78 47.5 Q83 47.5 87 50"], width: 2, opacity: 0.7)
    guard !outline else { return }
    painter.fill(ArtShape.circle(28.5, 45.5, 1.9), .color(.white))
    painter.fill(ArtShape.circle(91.5, 45.5, 1.9), .color(.white))
    painter.fill(ArtShape.circle(32.8, 46.6, 1.1), .color(Color(art: 0xffe0f0)))
    painter.fill(ArtShape.circle(87.2, 46.6, 1.1), .color(Color(art: 0xffe0f0)))
  }

  private func retro(_ painter: ArtPainter) {
    let tortoise = Gradient(
      art: (0x6b3514, 0, 1), (0xb8692c, 0.3, 1), (0x4a220c, 0.55, 1), (0xa45a22, 0.8, 1),
      (0x3d1b08, 1, 1))

    temples(painter, ["M29.5 50 L18.5 48.5", "M90.5 50 L101.5 48.5"], paint(0x5a2a10), width: 4)
    lenses(
      painter,
      [ArtShape.rect(29.5, 45.5, 29, 25, radius: 7), ArtShape.rect(61.5, 45.5, 29, 25, radius: 7)],
      tint: .white, opacity: 0.12,
      rim: metal(tortoise, start: .topLeading, end: .bottomTrailing), width: outline ? 4 : 5)
    painter.stroke(svg("M57.5 53 Q60 49.5 62.5 53"), paint(0x6b3514), width: 4, cap: .round)
    highlight(painter, ["M34 50.5 L41 50.5", "M66 50.5 L73 50.5"], width: 1.8, opacity: 0.7)
    guard !outline else { return }
    painter.fill(ArtShape.circle(31, 47.5, 1.2), .color(Color(art: 0xf3d9a4)))
    painter.fill(ArtShape.circle(89, 47.5, 1.2), .color(Color(art: 0xf3d9a4)))
  }

  private func monocle(_ painter: ArtPainter) {
    if let chain = chain.path {
      painter.stroke(svg(chain), paint(0xe0a534), width: 1.8, cap: .round, dash: [2.6, 1.8])
    }
    lenses(
      painter, [ArtShape.circle(76, 58, 14.5)], tint: .white, opacity: 0.16,
      rim: metal(gold, start: .top, end: .bottom), width: 3.6)
    guard !outline else { return }
    painter.stroke(
      ArtShape.circle(76, 58, 12), .color(Color(art: 0x9c6b12)), width: 0.9, opacity: 0.7)
    highlight(painter, ["M67 51 Q70 46.5 75 45.5"], width: 2.2, opacity: 0.75)
    painter.fill(ArtShape.circle(chain.stud.x, chain.stud.y, 1.8), .color(Color(art: 0xf2b53c)))
  }

  private func diamond(_ painter: ArtPainter) {
    let rim = paint(0x2f55d4)

    temples(painter, ["M31.5 56.5 L19 51.5", "M88.5 56.5 L101 51.5"], paint(0x2341a8), width: 3.4)
    lenses(
      painter, mirrored("M44 43.5 L57.5 58 L44 72.5 L30.5 58 Z"), tint: Color(art: 0x9fdcff),
      opacity: 0.3, rim: rim, width: 3.8, join: .round)
    painter.stroke(svg("M57.5 58 L62.5 58"), rim, width: 3.4, cap: .round)
    highlight(painter, ["M36 55.5 L41.5 49.5", "M68 55.5 L73.5 49.5"], width: 2, opacity: 0.8)
  }

  private static let heartLens =
    "M44 71 C38 66.5 29.5 60.5 29.5 52.8 C29.5 48 33 45 37 45 C40.3 45 42.6 47 44 49.6 C45.4 47 47.7 45 51 45 C55 45 58.5 48 58.5 52.8 C58.5 60.5 50 66.5 44 71 Z"

  private func heart(_ painter: ArtPainter) {
    let rim = paint(0xe11d48)

    temples(painter, ["M30 51 L19 48.5", "M90 51 L101 48.5"], paint(0xbe123c), width: 3.2)
    lenses(
      painter, mirrored(Self.heartLens), tint: Color(art: 0xff8fb0), opacity: 0.28, rim: rim,
      width: 3.8, join: .round)
    painter.stroke(svg("M57.5 52.5 Q60 50 62.5 52.5"), rim, width: 3.4, cap: .round)
    highlight(
      painter, ["M33.5 51.5 Q34.5 48.5 37.5 48.2", "M65.5 51.5 Q66.5 48.5 69.5 48.2"], width: 2,
      opacity: 0.8)
  }

  private func shutter(_ painter: ArtPainter) {
    let rim = paint(0xf2600f)

    temples(painter, ["M30 51 L19 49", "M90 51 L101 49"], paint(0xc24a06), width: 3.4)
    lenses(
      painter,
      [
        ArtShape.rect(29.5, 46.5, 29, 23, radius: 4.5),
        ArtShape.rect(61.5, 46.5, 29, 23, radius: 4.5),
      ],
      tint: .white, opacity: 0.12, rim: rim, width: 3.6)
    for y in [52, 56, 60, 64] {
      painter.stroke(svg("M31 \(y) L57 \(y) M63 \(y) L89 \(y)"), rim, width: 2.4)
    }
    painter.stroke(svg("M57.5 54 Q60 51 62.5 54"), rim, width: 3.4, cap: .round)
    highlight(painter, ["M33.5 49.4 L39 49.4", "M65.5 49.4 L71 49.4"], width: 1.6, opacity: 0.75)
  }

  private func halfMoon(_ painter: ArtPainter) {
    temples(painter, ["M31 59.5 L19 54", "M89 59.5 L101 54"], inkPaint, width: 3.2)
    lenses(
      painter, mirrored("M30.5 59.5 L57.5 59.5 A13.5 12.5 0 0 1 30.5 59.5 Z"), tint: .white,
      opacity: 0.16, rim: inkPaint, width: 3.6, join: .round)
    painter.stroke(svg("M57.5 59.5 Q60 56.5 62.5 59.5"), inkPaint, width: 3.2, cap: .round)
    highlight(
      painter, ["M35.5 63 Q37.5 67 41.5 68", "M67.5 63 Q69.5 67 73.5 68"], width: 2, opacity: 0.75)
  }

  private func goggles(_ painter: ArtPainter) {
    for path in ["M30 57 L16.5 55", "M90 57 L103.5 55"] {
      painter.stroke(svg(path), inkPaint, width: 8)
    }
    let bridge = ArtShape.rect(56, 52, 8, 11)
    if !outline {
      painter.fill(bridge, inkPaint)
    }
    painter.stroke(bridge, inkPaint, width: 2.4, join: .round)
    lenses(
      painter, [ArtShape.circle(44, 58, 14), ArtShape.circle(76, 58, 14)],
      tint: Color(art: 0xffb93d), opacity: 0.38, rim: inkPaint, width: 5)
    for x in [44.0, 76.0] {
      painter.stroke(ArtShape.circle(x, 58, 11), paint(0xe0a534), width: 1.8)
    }
    highlight(
      painter, ["M36.5 52.5 Q39 49.5 43 49", "M68.5 52.5 Q71 49.5 75 49"], width: 2.2,
      opacity: 0.75)
  }

  private func hexagon(_ painter: ArtPainter) {
    let rim = paint(0xc0603f)

    temples(painter, ["M30.5 56.5 L19 51.5", "M89.5 56.5 L101 51.5"], paint(0x9c4a2e), width: 3.2)
    lenses(
      painter,
      mirrored("M29.5 58 L36.75 45.4 L51.25 45.4 L58.5 58 L51.25 70.6 L36.75 70.6 Z"),
      tint: Color(art: 0xffd6c4), opacity: 0.22, rim: rim, width: 3.6, join: .round)
    painter.stroke(svg("M58.5 58 L61.5 58"), rim, width: 3.4, cap: .round)
    highlight(painter, ["M34.5 55.5 L38.5 48.8", "M66.5 55.5 L70.5 48.8"], width: 2, opacity: 0.75)
  }

  private func flipUp(_ painter: ArtPainter) {
    temples(
      painter,
      [
        "M31 55 L19 51", "M89 55 L101 51", "M37.5 44.5 L36.5 40.5", "M50.5 44.5 L51.5 40.5",
        "M69.5 44.5 L68.5 40.5", "M82.5 44.5 L83.5 40.5",
      ], inkPaint, width: 3.4)
    lenses(
      painter, [ArtShape.ellipse(44, 36.5, 14, 5), ArtShape.ellipse(76, 36.5, 14, 5)],
      tint: Color(art: 0x1d5a4c), opacity: 0.9, rim: inkPaint, width: 3)
    lenses(
      painter, [ArtShape.circle(44, 58, 13.5), ArtShape.circle(76, 58, 13.5)], tint: .white,
      opacity: 0.14, rim: inkPaint, width: 3.8)
    painter.stroke(svg("M57.5 56.5 Q60 53 62.5 56.5"), inkPaint, width: 3.4, cap: .round)
    highlight(
      painter, ["M35.5 51 Q38 47.5 42.5 46.8", "M67.5 51 Q70 47.5 74.5 46.8"], width: 2,
      opacity: 0.75)
    highlight(painter, ["M36 34.5 L42 33.6", "M68 34.5 L74 33.6"], width: 2, opacity: 0.45)
  }
}

/// One pair alone, drawn as the buddy wears it, for the collection: main's `BuddyGlassesArt`. Every
/// pair's box is 90 by 50 units of the face, so pairs side by side share a size, and centers on the
/// pair's ink, so it sits on the middle of its row or tile: most pairs on the eyes (x 60, y 58).
/// Give it a width; its height follows.
struct GlassesMark: View {
  let pair: GlassesPair
  var tone = GlassesTone.color

  @Environment(\.colorScheme) private var colorScheme

  static let size = CGSize(width: 90, height: 50)

  private var box: CGRect {
    let middle = pair.inkMiddle
    return CGRect(
      x: middle.x - Self.size.width / 2, y: middle.y - Self.size.height / 2,
      width: Self.size.width, height: Self.size.height)
  }

  var body: some View {
    Canvas { context, size in
      let box = box
      let scale = min(size.width / box.width, size.height / box.height)
      var context = context
      context.translateBy(x: size.width / 2, y: size.height / 2)
      context.scaleBy(x: scale, y: scale)
      context.translateBy(x: -box.midX, y: -box.midY)

      BuddyGlassesArt(
        pair: pair, tone: tone, ink: colorScheme == .dark ? Color(.foreground) : glassesInk,
        chain: .short
      )
      .draw(ArtPainter(context: context, poses: [:]))
    }
    .aspectRatio(Self.size.width / Self.size.height, contentMode: .fit)
    .accessibilityHidden(true)
  }
}

enum Spark {
  private static let box = 24.0

  /// The spark `size` wide with its top-left corner at `x`, `y`.
  static func path(x: Double, y: Double, size: Double) -> Path {
    svg("M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z")
      .applying(
        CGAffineTransform(translationX: x, y: y).scaledBy(x: size / box, y: size / box))
  }
}
