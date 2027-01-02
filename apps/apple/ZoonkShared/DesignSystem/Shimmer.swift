import SwiftUI

/// Main's `shimmer`: a light passing over a wait's words while it waits, so a line that names the
/// work moves with it. Reduce Motion keeps the words still.
struct Shimmer: ViewModifier {
  var isActive = true

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.colorScheme) private var colorScheme
  @State private var phase = 0.0

  func body(content: Content) -> some View {
    if isActive, !reduceMotion {
      content
        .overlay {
          GeometryReader { proxy in
            let band = proxy.size.width * 0.6

            LinearGradient(
              colors: [.clear, highlight, .clear], startPoint: .leading, endPoint: .trailing
            )
            .frame(width: band)
            .offset(x: -band + (proxy.size.width + band) * phase)
          }
          .flipsForRightToLeftLayoutDirection(true)
          .mask(content)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
        }
        .onAppear {
          withAnimation(.linear(duration: 2).repeatForever(autoreverses: false)) { phase = 1 }
        }
    } else {
      content
    }
  }

  /// Lighter than the words in light mode and brighter in dark, as main's highlight is.
  private var highlight: Color {
    colorScheme == .dark ? Color(.foreground).opacity(0.8) : Color(.background).opacity(0.75)
  }
}

extension View {
  func shimmering(_ isActive: Bool = true) -> some View {
    modifier(Shimmer(isActive: isActive))
  }
}
