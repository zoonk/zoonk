import SwiftUI

/// Main's `Belt`: a belt in its color, knotted once it's earned and folded while it's still ahead,
/// at any size from a row's mark to a screen's object. White and Black take an outline where the
/// page would swallow them. Hidden from VoiceOver; the row or screen names it.
struct Belt: View {
  @Environment(\.colorScheme) private var colorScheme

  let belt: ProgressBelt
  var tied = true

  var body: some View {
    let drawing = tied ? Self.tied : Self.folded
    let box =
      tied ? CGRect(x: 0, y: 0, width: 44, height: 30) : CGRect(x: 3.5, y: 0, width: 37, height: 30)

    Canvas { context, size in
      let scale = min(size.width / box.width, size.height / box.height)
      let origin = CGPoint(
        x: (size.width - box.width * scale) / 2 - box.minX * scale,
        y: (size.height - box.height * scale) / 2 - box.minY * scale)
      let shape = drawing.applying(
        CGAffineTransform(translationX: origin.x, y: origin.y).scaledBy(x: scale, y: scale))

      if let outline {
        context.stroke(
          shape, with: .color(outline), style: StrokeStyle(lineWidth: 2, lineJoin: .round))
      }

      context.fill(shape, with: .color(fill))
    }
    .aspectRatio(box.width / box.height, contentMode: .fit)
    .accessibilityHidden(true)
  }

  private var fill: Color {
    belt == .black && colorScheme == .dark ? .black : belt.color
  }

  private var outline: Color? {
    switch belt {
    case .white: colorScheme == .dark ? nil : Color(.foreground).opacity(0.5)
    case .black: colorScheme == .dark ? Color.white.opacity(0.5) : nil
    default: nil
    }
  }

  static let tied: Path = {
    var path = Path()
    path.addLines([
      CGPoint(x: 18.6, y: 12.5), CGPoint(x: 22.4, y: 12.5), CGPoint(x: 16.6, y: 27.6),
      CGPoint(x: 12.2, y: 27.6),
    ])
    path.closeSubpath()
    path.addLines([
      CGPoint(x: 21.6, y: 12.5), CGPoint(x: 25.4, y: 12.5), CGPoint(x: 31.8, y: 27.6),
      CGPoint(x: 27.4, y: 27.6),
    ])
    path.closeSubpath()
    path.addRoundedRect(
      in: CGRect(x: 1.5, y: 6, width: 41, height: 8), cornerSize: CGSize(width: 2, height: 2))
    path.addRoundedRect(
      in: CGRect(x: 17, y: 3.5, width: 10, height: 13), cornerSize: CGSize(width: 3, height: 3))
    return path
  }()

  static let folded: Path = {
    var path = Path()
    path.addRoundedRect(
      in: CGRect(x: 5, y: 7.5, width: 34, height: 7), cornerSize: CGSize(width: 2, height: 2))
    path.addRoundedRect(
      in: CGRect(x: 5, y: 15.5, width: 34, height: 7), cornerSize: CGSize(width: 2, height: 2))
    path.addRoundedRect(
      in: CGRect(x: 31, y: 7.5, width: 8, height: 15), cornerSize: CGSize(width: 2, height: 2))
    return path
  }()
}

/// Main's `LevelBelt`: a belt with its levels on it, tied and stitched, one white stripe on its rank
/// bar per level reached. `share` fills the next stripe by how close it is; `marked` rings the
/// newest stripe where the screen is about it.
struct LevelBelt: View {
  @Environment(\.colorScheme) private var colorScheme

  let belt: ProgressBelt
  let level: Int
  var share: Double?
  var marked = false

  private static let levels = 10
  private static let box = CGSize(width: 300, height: 136)
  private static let strap = CGRect(x: 0, y: 18, width: 300, height: 44)
  private static let rank = (left: 186.0, width: 96.0)
  private static let stripe = (height: 34.0, pitch: 9.0, top: 23.0, width: 4.5)
  private static let halo = 3.0

  private var isLight: Bool { [.white, .yellow, .orange, .green].contains(belt) }

  private var color: Color { belt == .black ? .black : belt.color }

  private var edge: Color? {
    switch belt {
    case .white: Color(.foreground).opacity(0.4)
    case .black: colorScheme == .dark ? Color.white.opacity(0.35) : nil
    default: nil
    }
  }

  var body: some View {
    Canvas { context, size in
      let scale = min(size.width / Self.box.width, size.height / Self.box.height)
      context.translateBy(
        x: (size.width - Self.box.width * scale) / 2, y: (size.height - Self.box.height * scale) / 2
      )
      context.scaleBy(x: scale, y: scale)
      draw(in: context)
    }
    .aspectRatio(Self.box.width / Self.box.height, contentMode: .fit)
    .accessibilityHidden(true)
  }

  private func draw(in context: GraphicsContext) {
    let tails = [
      polygon([(134, 58), (160, 58), (122, 132), (92, 132)]),
      polygon([(140, 58), (166, 58), (208, 132), (178, 132)]),
    ]

    for tail in tails {
      context.fill(tail, with: .color(color))
      context.fill(tail, with: .color(.black.opacity(0.12)))
      if let edge { context.stroke(tail, with: .color(edge), lineWidth: 1.5) }
    }

    let strap = Path(roundedRect: Self.strap, cornerRadius: 7)
    context.fill(strap, with: .color(color))
    if let edge { context.stroke(strap, with: .color(edge), lineWidth: 1.5) }

    var stitches = Path()
    for (from, to) in [(10.0, 124.0), (176.0, 290.0)] {
      for y in [Self.strap.minY + 12, Self.strap.maxY - 12] {
        stitches.move(to: CGPoint(x: from, y: y))
        stitches.addLine(to: CGPoint(x: to, y: y))
      }
    }
    context.stroke(
      stitches, with: .color(isLight ? .black.opacity(0.15) : .white.opacity(0.25)),
      style: StrokeStyle(lineWidth: 1.25, dash: [5, 4]))

    let rank = CGRect(
      x: Self.rank.left, y: Self.strap.minY, width: Self.rank.width, height: Self.strap.height)
    context.fill(
      Path(rank),
      with: .color(belt == .black ? Color(red: 0.73, green: 0.11, blue: 0.11) : Color(white: 0.04)))
    if colorScheme == .dark {
      context.stroke(Path(rank), with: .color(.white.opacity(0.25)), lineWidth: 1)
    }

    let first =
      Self.rank.left
      + (Self.rank.width - Self.stripe.pitch * Double(Self.levels) + Self.stripe.width) / 2

    for index in 0..<Self.levels {
      let slot = CGRect(
        x: first + Double(index) * Self.stripe.pitch, y: Self.stripe.top, width: Self.stripe.width,
        height: Self.stripe.height)

      if index >= level {
        context.fill(Path(roundedRect: slot, cornerRadius: 1), with: .color(.white.opacity(0.15)))

        if index == level, let share, share > 0 {
          let height = slot.height * min(share, 1)
          context.fill(
            Path(
              roundedRect: CGRect(
                x: slot.minX, y: slot.maxY - height, width: slot.width, height: height),
              cornerRadius: 1),
            with: .color(.brain))
        }

        continue
      }

      let isNewest = index == level - 1

      if isNewest, marked {
        context.fill(
          Path(roundedRect: slot.insetBy(dx: -Self.halo, dy: -Self.halo), cornerRadius: Self.halo),
          with: .color(.white.opacity(0.75)))
      }

      context.fill(Path(roundedRect: slot, cornerRadius: 1), with: .color(.white))
    }

    let knot = Path(roundedRect: CGRect(x: 128, y: 8, width: 44, height: 64), cornerRadius: 11)
    context.fill(knot, with: .color(color))
    context.stroke(knot, with: .color(edge ?? .black.opacity(0.15)), lineWidth: 1.5)
  }

  private func polygon(_ points: [(Double, Double)]) -> Path {
    var path = Path()
    path.addLines(points.map { CGPoint(x: $0.0, y: $0.1) })
    path.closeSubpath()
    return path
  }
}

extension ProgressBelt {
  var color: Color {
    switch self {
    case .white:
      Color(.beltWhite)
    case .yellow:
      Color(.beltYellow)
    case .orange:
      Color(.beltOrange)
    case .green:
      Color(.beltGreen)
    case .blue:
      Color(.beltBlue)
    case .purple:
      Color(.beltPurple)
    case .brown:
      Color(.beltBrown)
    case .red:
      Color(.beltRed)
    case .gray:
      Color(.beltGray)
    case .black:
      Color(.beltBlack)
    }
  }
}
