import SwiftUI

/// Shows once, wordlessly, that this drawing is touched, and how: it goes when they do it. With
/// Reduce Motion it stands still, and isn't there when it would point at one of several things.
struct DrawingHand: View {
  let way: DrawingHandWay
  let book: DrawingBook

  var body: some View {
    GeometryReader { proxy in
      TouchHand(way: way, scale: proxy.size.width / book.size.width)
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

/// The hand of a drawn lesson over a tool, from the anchor it's put on: once, before the first
/// touch, it shows what's touched and how.
struct ToolHand: View {
  /// Where it moves from its place, in points; over things to tap, it never rests on the answer.
  var through: [CGPoint] = []
  /// Over several things to tap, one of which is the answer.
  var isChoice = false

  var body: some View {
    TouchHand(
      way: DrawingHandWay(
        from: .zero, through: through.first ?? .zero, to: through.last ?? .zero, isChoice: isChoice),
      scale: 1
    )
    .frame(width: 0, height: 0, alignment: .topLeading)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

private struct TouchHand: View {
  private static let size: CGFloat = 28
  /// From the middle of what it touches, so that stays in sight.
  private static let away = CGSize(width: 3, height: 5)
  nonisolated private static let fingertip = UnitPoint(x: 0.405, y: 0.08)

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let way: DrawingHandWay
  /// Points for each unit the way is in.
  let scale: CGFloat

  var body: some View {
    let hand =
      symbol
      .alignmentGuide(.leading) { $0.width * Self.fingertip.x }
      .alignmentGuide(.top) { $0.height * Self.fingertip.y }
      .frame(width: 0, height: 0, alignment: .topLeading)
      .offset(
        x: (way.first.x + Self.away.width) * scale, y: (way.first.y + Self.away.height) * scale)

    if reduceMotion {
      if !way.isChoice { hand }
    } else {
      hand.keyframeAnimator(initialValue: CGSize.zero, repeating: true) { hand, moved in
        hand.offset(x: moved.width * scale, y: moved.height * scale)
      } keyframes: { _ in
        LinearKeyframe(.zero, duration: 0.29)
        LinearKeyframe(offset(to: way.second), duration: 0.72, timingCurve: .easeInOut)
        LinearKeyframe(offset(to: way.second), duration: 0.36)
        LinearKeyframe(offset(to: way.last), duration: 0.72, timingCurve: .easeInOut)
        LinearKeyframe(offset(to: way.last), duration: 0.36)
        LinearKeyframe(.zero, duration: 0.72, timingCurve: .easeInOut)
        LinearKeyframe(.zero, duration: 0.43)
      }
    }
  }

  /// The filled symbol under the outlined one, whose weights make them fit.
  private var symbol: some View {
    ZStack {
      Image(systemName: "hand.point.up.fill")
        .font(.system(size: Self.size * scale, weight: .bold))
        .foregroundStyle(Color(.background))
      Image(systemName: "hand.point.up")
        .font(.system(size: Self.size * scale, weight: .medium))
        .foregroundStyle(Color(.foreground))
    }
    .fixedSize()
    // VoiceOver reads a moving picture even when what holds it is hidden.
    .accessibilityHidden(true)
  }

  private func offset(to point: CGPoint) -> CGSize {
    CGSize(width: point.x - way.first.x, height: point.y - way.first.y)
  }
}
