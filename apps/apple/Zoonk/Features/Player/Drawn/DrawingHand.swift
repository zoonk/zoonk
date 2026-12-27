import SwiftUI

/// Shows once, wordlessly, that this drawing is touched, and how: it goes when they do it. With
/// Reduce Motion it stands still, and isn't there when it would point at one of several things.
struct DrawingHand: View {
  /// In the drawing's own units, as everything here.
  private static let size: CGFloat = 28
  /// From the middle of what it touches, so that stays in sight.
  private static let away = CGSize(width: 3, height: 5)
  nonisolated private static let fingertip = UnitPoint(x: 0.405, y: 0.08)

  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  let way: DrawingHandWay
  let book: DrawingBook

  var body: some View {
    GeometryReader { proxy in
      let scale = proxy.size.width / book.size.width
      let hand = hand(scale: scale)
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
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  /// The filled symbol under the outlined one, whose weights make them fit.
  private func hand(scale: CGFloat) -> some View {
    ZStack {
      Image(systemName: "hand.point.up.fill")
        .font(.system(size: Self.size * scale, weight: .bold))
        .foregroundStyle(Color(.background))
      Image(systemName: "hand.point.up")
        .font(.system(size: Self.size * scale, weight: .medium))
        .foregroundStyle(Color(.foreground))
    }
    .fixedSize()
  }

  private func offset(to point: CGPoint) -> CGSize {
    CGSize(width: point.x - way.first.x, height: point.y - way.first.y)
  }
}
