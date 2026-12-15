import SwiftUI

struct BeltRack: View {
  @Environment(\.horizontalSizeClass) private var sizeClass

  @ScaledMetric(relativeTo: .caption) private var column = 64.0
  let current: ProgressBelt

  var body: some View {
    ViewThatFits(in: .horizontal) {
      rack(columns: 10)
      rack(columns: 5)
      rack(columns: 2)
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Belt progression", tableName: "Progress", comment: "Title of the belts on the Level page"
      ))
  }

  private func rack(columns: Int) -> some View {
    let currentIndex = ProgressBelt.allCases.firstIndex(of: current) ?? 0
    let beltWidth: CGFloat = sizeClass == .regular ? 52 : 32

    return LazyVGrid(columns: Array(repeating: GridItem(spacing: 0), count: columns), spacing: 16) {
      ForEach(Array(ProgressBelt.allCases.enumerated()), id: \.element) { index, belt in
        VStack(spacing: 6) {
          Belt(belt: belt, tied: index <= currentIndex)
            .padding(.horizontal, 3)
            .frame(width: beltWidth, height: sizeClass == .regular ? 38 : 26)
            .background {
              if index == currentIndex {
                RoundedRectangle(cornerRadius: 8, style: .continuous).fill(.selectedTint)
              }
            }
          name(belt, index: index, currentIndex: currentIndex)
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
    .frame(minWidth: column * CGFloat(columns))
  }

  private func name(_ belt: ProgressBelt, index: Int, currentIndex: Int) -> some View {
    Text(belt.shortTitle)
      .typeStyle(.small.weight(index == currentIndex ? .medium : .regular))
      .foregroundStyle(
        index == currentIndex
          ? AnyShapeStyle(.primary)
          : index < currentIndex ? AnyShapeStyle(.mutedForeground) : AnyShapeStyle(.faint)
      )
      .multilineTextAlignment(.center)
      .fixedSize(horizontal: false, vertical: true)
  }
}
