import SwiftUI
import Testing

@testable import Zoonk

/// Updating is the only way on, so its button has to be whole in any window, at any text size.
struct UpdatePosterLayoutTests {
  @Test(arguments: [
    "Update Zoonk, <em>keep learning.</em>", "Zoonk aktualisieren, <em>weiterlernen.</em>",
    "<em>学習を続けるために</em>Zoonkを更新",
  ])
  func theButtonIsWholeAndNothingOverlapsInAnyWindow(marked: String) {
    let title = UpdatePosterTitle(marked)
    let advance = { (text: String) in
      text.unicodeScalars.reduce(0.0) { $0 + ($1.value > 0x3000 ? 1 : 0.58) }
    }

    // A window's first frame, which traps on a range that ends before it starts.
    for size in [CGSize.zero, CGSize(width: 40, height: 1032), CGSize(width: 1376, height: 0)] {
      for hinge in [nil, 0...8] as [ClosedRange<CGFloat>?] {
        _ = UpdatePosterLayout(
          size: size, insets: EdgeInsets(), hinge: hinge, title: title, textScale: 1,
          buttonTextScale: 1, buddy: CGSize(width: 59, height: 98), titleWidth: advance,
          buttonWidth: 7.5)
      }
    }

    for width in stride(from: 300.0, through: 1400, by: 50) {
      for height in stride(from: 300.0, through: 1400, by: 50) {
        for textScale in [1, 1.3, 1.76] {
          let window = CGRect(x: 0, y: 0, width: width, height: height)
          let layout = UpdatePosterLayout(
            size: window.size, insets: EdgeInsets(top: 24, leading: 0, bottom: 24, trailing: 0),
            hinge: nil, title: title, textScale: textScale,
            buttonTextScale: 1 + 3 * (textScale - 1), buddy: CGSize(width: 59, height: 98),
            titleWidth: advance, buttonWidth: 7.5)
          let lines = title.lines(within: layout.title.width / layout.titleSize, width: advance)

          #expect(window.contains(layout.button), "\(window.size) at \(textScale)")
          #expect(window.contains(layout.title), "\(window.size) at \(textScale)")
          #expect(!layout.title.intersects(layout.button), "\(window.size) at \(textScale)")
          #expect(
            lines.allSatisfy { advance($0.text) * layout.titleSize <= layout.title.width + 0.5 })
        }
      }
    }
  }
}
