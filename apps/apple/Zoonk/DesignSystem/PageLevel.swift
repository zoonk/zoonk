import SwiftUI
import UIKit

extension View {
  /// iPadOS raises a window smaller than the screen to the elevated level, where a dark page turns
  /// from black to a gray that hides the tiles, tracks and lines on it.
  func keepsPageColor() -> some View {
    background { PageLevel() }
  }
}

private struct PageLevel: UIViewRepresentable {
  func makeUIView(context: Context) -> LevelView { LevelView() }

  func updateUIView(_ view: LevelView, context: Context) {}

  final class LevelView: UIView {
    override func didMoveToWindow() {
      super.didMoveToWindow()
      window?.traitOverrides.userInterfaceLevel = .base
    }
  }
}
