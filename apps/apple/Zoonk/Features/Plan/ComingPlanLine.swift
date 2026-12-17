import SwiftUI

/// Main's coming stops: a plan's lessons and a practice still to come, as a picture and not a
/// choice, on the choice's tailor card and on the Plan of a goal in setup. Each stop sits in the
/// middle of its quarter, so the line reaches back until the first one starts on the column's edge,
/// and its fade runs on from the last stop.
struct ComingPlanLine: View {
  var body: some View {
    ReachBack {
      StopsLine(
        stops: [.init(.later), .init(.later), .init(.later, kind: .practice), .init(.later)],
        next: nil, state: .later, runsOn: true, label: Text(verbatim: "")
      )
    }
    .frame(maxWidth: .infinity)
    .accessibilityHidden(true)
  }
}

/// Lays the line out wider than its column by `reach` and starts it that far before the column, in
/// one layout pass, so the line, its stops and its fade always share one width.
private struct ReachBack: Layout {
  /// Four cells share the line's width, the fade running on in the last one's second half, and a
  /// later stop's mark is 28 wide: reaching back this far starts the first mark on the edge.
  private static func reach(_ width: CGFloat) -> CGFloat {
    max(0, (width - 112) / 7)
  }

  private static func proposal(_ width: CGFloat, height: CGFloat?) -> ProposedViewSize {
    ProposedViewSize(width: width + reach(width), height: height)
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let line = subviews.first else { return .zero }

    guard let width = proposal.width else {
      return line.sizeThatFits(proposal)
    }

    let size = line.sizeThatFits(Self.proposal(width, height: proposal.height))
    return CGSize(width: width, height: size.height)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(
      at: CGPoint(x: bounds.minX - Self.reach(bounds.width), y: bounds.minY), anchor: .topLeading,
      proposal: Self.proposal(bounds.width, height: bounds.height))
  }
}
