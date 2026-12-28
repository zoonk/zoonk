import SwiftUI

extension LayoutSubviews {
  /// Puts each view at its frame, measured from the top left of `bounds`.
  func place(at frames: [CGRect], in bounds: CGRect) {
    for (subview, frame) in zip(self, frames) {
      subview.place(
        at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
        proposal: ProposedViewSize(frame.size))
    }
  }
}
