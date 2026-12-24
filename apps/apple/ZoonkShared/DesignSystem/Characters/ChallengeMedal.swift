import SwiftUI

/// The Challenge wins trophy's tiers, by the API's key.
enum MedalTier: String, CaseIterable, Sendable {
  case bronze, silver, gold
}

/// Main's `ChallengeMedal`: the Trickster beaten, inside a rim that changes with the tier. The rim's
/// shape tells the tier first (bronze one plain band, silver two rings, gold scalloped) and its
/// metal second, so it reads in one color. `outline` is the same rim in one neutral color with an
/// empty middle, for a tier not reached yet. Give it a square frame; it reads from 16pt.
struct ChallengeMedal: View {
  let tier: MedalTier
  var tone = GlassesTone.color

  private static let box = CGRect(x: 0, y: 0, width: 100, height: 100)
  /// Where the Trickster's face box sits in the medal, as main places it.
  private static let face = CGRect(x: 13.8, y: 7.6, width: 72.3, height: 72.3)
  private static let tricksterFace = TricksterArt(faceOnly: true).viewBox

  var body: some View {
    Canvas { context, size in
      let scale = min(size.width, size.height) / Self.box.width
      var context = context
      context.translateBy(
        x: (size.width - Self.box.width * scale) / 2, y: (size.height - Self.box.height * scale) / 2
      )
      context.scaleBy(x: scale, y: scale)

      let painter = ArtPainter(context: context, poses: [:])
      MedalRim(tier: tier, outline: tone == .outline).draw(painter)

      guard tone == .color else { return }
      let face = Self.face
      let source = Self.tricksterFace
      let place = CGAffineTransform(translationX: face.minX, y: face.minY)
        .scaledBy(x: face.width / source.width, y: face.height / source.height)
        .translatedBy(x: -source.minX, y: -source.minY)
      var faceContext = context
      faceContext.concatenate(place)
      TricksterArt(faceOnly: true).draw(
        ArtPainter(context: faceContext, poses: TricksterExpression.defeated.poses),
        face: .defeated)
    }
    .aspectRatio(1, contentMode: .fit)
    .accessibilityHidden(true)
  }
}

private struct MedalRim {
  let tier: MedalTier
  let outline: Bool

  /// Sixteen scallops around the gold rim.
  private static let scallops = svg(
    "M41.51 7.34 Q50 -1.2 58.49 7.34 Q69.59 2.7 74.17 13.83 Q86.2 13.8 86.17 25.83 Q97.3 30.41 92.66 41.51 Q101.2 50 92.66 58.49 Q97.3 69.59 86.17 74.17 Q86.2 86.2 74.17 86.17 Q69.59 97.3 58.49 92.66 Q50 101.2 41.51 92.66 Q30.41 97.3 25.83 86.17 Q13.8 86.2 13.83 74.17 Q2.7 69.59 7.34 58.49 Q-1.2 50 7.34 41.51 Q2.7 30.41 13.83 25.83 Q13.8 13.8 25.83 13.83 Q30.41 2.7 41.51 7.34 Z"
  )

  private var metal: (edge: UInt32, field: UInt32, stops: [UInt32]) {
    switch tier {
    case .bronze: (0x7a3f17, 0xfdf0e4, [0xf6c196, 0xcd8049, 0x8f4f24])
    case .silver: (0x5d6776, 0xf1f4f8, [0xfbfcfe, 0xb9c2ce, 0x7f8a99])
    case .gold: (0xa8690c, 0xfff6dc, [0xffe9a8, 0xf2b53c, 0xc27d12])
    }
  }

  func draw(_ painter: ArtPainter) {
    let metal = metal
    let line = ArtPaint.color(outline ? .mutedForeground : Color(art: metal.edge))
    let width: CGFloat = outline ? 4 : 2.4
    let stops = metal.stops.enumerated().map { index, hex in
      Gradient.Stop(color: Color(art: hex), location: Double(index) / Double(metal.stops.count - 1))
    }
    let shine = ArtPaint.linear(Gradient(stops: stops), start: .topLeading, end: .bottomTrailing)

    let edge = tier == .gold ? Self.scallops : ArtShape.circle(50, 50, 47)
    if !outline {
      painter.fill(edge, shine)
    }
    painter.stroke(edge, line, width: width, join: .round)

    switch tier {
    case .silver:
      painter.stroke(ArtShape.circle(50, 50, 40), line, width: outline ? 4 : 3.4)
    case .gold:
      painter.stroke(ArtShape.circle(50, 50, 38.5), line, width: outline ? 4 : 2.6)
    case .bronze:
      break
    }

    let field = ArtShape.circle(50, 50, 32)
    if !outline {
      painter.fill(field, .color(Color(art: metal.field)))
    }
    painter.stroke(field, line, width: width)

    if !outline {
      painter.stroke(
        svg("M64 14.5 A38 38 0 0 1 85.5 36"), .color(.white), width: 3, opacity: 0.7, cap: .round)
    }
  }
}
