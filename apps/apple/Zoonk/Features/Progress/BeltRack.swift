import SwiftUI

struct BeltRack: View {
  @Environment(\.horizontalSizeClass) private var sizeClass

  let current: ProgressBelt

  var body: some View {
    let currentIndex = ProgressBelt.allCases.firstIndex(of: current) ?? 0
    let beltWidth: CGFloat = sizeClass == .regular ? 52 : 32

    VStack(spacing: 6) {
      // The first and last belts sit on the column's edges, as the page's other parts do.
      HStack(spacing: 0) {
        ForEach(Array(ProgressBelt.allCases.enumerated()), id: \.element) { index, belt in
          if index > 0 {
            Spacer(minLength: 0)
          }

          Belt(belt: belt, tied: index <= currentIndex)
            .padding(.horizontal, 3)
            .frame(width: beltWidth, height: sizeClass == .regular ? 38 : 26)
            .background {
              if index == currentIndex {
                RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.selectedTint)
              }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(Text(belt.localizedTitle))
            .accessibilityValue(
              index <= currentIndex
                ? Text(
                  "Earned", tableName: "Progress",
                  comment: "[belt-status] VoiceOver: the learner has earned this belt.")
                : Text("Upcoming", tableName: "Progress")
            )
            .accessibilityAddTraits(index == currentIndex ? .isSelected : [])
        }
      }

      // Every belt is named only when no name would crowd its neighbor's column; otherwise only
      // the learner's, kept inside the row.
      ViewThatFits(in: .horizontal) {
        BeltColumns(count: ProgressBelt.allCases.count, beltWidth: beltWidth) {
          ForEach(Array(ProgressBelt.allCases.enumerated()), id: \.element) { index, belt in
            name(belt, index: index, currentIndex: currentIndex)
          }
        }

        BeltColumns(count: ProgressBelt.allCases.count, beltWidth: beltWidth, only: currentIndex) {
          name(current, index: currentIndex, currentIndex: currentIndex)
        }
      }
      .accessibilityHidden(true)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Belt progression", tableName: "Progress", comment: "Title of the belts on the Level page"
      ))
  }

  private func name(_ belt: ProgressBelt, index: Int, currentIndex: Int) -> some View {
    Text(belt.shortTitle)
      .typeStyle(.small.weight(index == currentIndex ? .medium : .regular))
      .foregroundStyle(
        index == currentIndex
          ? AnyShapeStyle(.primary)
          : index < currentIndex ? AnyShapeStyle(.mutedForeground) : AnyShapeStyle(.faint)
      )
      .lineLimit(1)
  }
}

/// Names under the rack's belts, each centered under its belt. With every name, its ideal width
/// keeps the widest name a few points from the next, so `ViewThatFits` drops to the learner's name
/// alone when one would crowd its neighbor. A name is moved in from the row's ends so it never
/// starts or ends outside the row.
private struct BeltColumns: Layout {
  let count: Int
  let beltWidth: CGFloat
  var only: Int?

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let sizes = subviews.map { $0.sizeThatFits(.unspecified) }
    let widest = sizes.map(\.width).max() ?? 0
    // Every name keeps a few points from the next one.
    let ideal =
      only == nil ? (widest + 4) * Double(max(count - 1, 0)) + max(widest, beltWidth) : widest

    return CGSize(width: proposal.width ?? ideal, height: sizes.map(\.height).max() ?? 0)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    let step = (bounds.width - beltWidth) / Double(max(count - 1, 1))

    for (index, subview) in subviews.enumerated() {
      let width = min(subview.sizeThatFits(.unspecified).width, bounds.width)
      let center = bounds.minX + beltWidth / 2 + step * Double(only ?? index)
      let x = min(max(center - width / 2, bounds.minX), bounds.maxX - width)

      subview.place(
        at: CGPoint(x: x, y: bounds.minY), anchor: .topLeading,
        proposal: ProposedViewSize(width: width, height: nil))
    }
  }
}
