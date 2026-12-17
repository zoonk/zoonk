import SwiftUI

/// Main's coming stops: a plan's lessons and a practice still to come, as a picture and not a
/// choice, on the choice's tailor card and on the Plan of a goal in setup. Each stop sits in the
/// middle of its quarter of what the run-on fade leaves, so the line reaches back until the first
/// one starts on the column's edge, as main's does.
struct ComingPlanLine: View {
  @State private var width = 0.0

  var body: some View {
    StopsLine(
      stops: [.init(.later), .init(.later), .init(.later, kind: .practice), .init(.later)],
      next: nil, state: .later, runsOn: true, label: Text(verbatim: "")
    )
    .padding(.leading, -Self.reach(width))
    .frame(maxWidth: .infinity)
    .onGeometryChange(for: Double.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .accessibilityHidden(true)
  }

  /// Four cells share the width the fade (at most 40) leaves, and a later stop's mark is 28 wide.
  private static func reach(_ width: Double) -> Double {
    max(0, (width - 152) / 7)
  }
}
