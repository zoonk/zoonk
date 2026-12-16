import SwiftUI

/// A list's groups as one row of small buttons that scrolls sideways, as main's tabs do where
/// there's no room beside the list: the open group checked. `nil` is every
/// group, and comes first.
struct FilterChips<ID: Hashable, Label: View>: View {
  @Environment(\.accessibilityReduceMotion) private var accessibilityReduceMotion

  @State private var width: CGFloat = 0

  let groups: [ID]
  @Binding var selection: ID?
  let name: Text
  @ViewBuilder let label: (ID?) -> Label

  var body: some View {
    ScrollViewReader { proxy in
      // A chip the column's edge cuts fades out, as main's row does, so the row reads as one that
      // scrolls.
      HorizontalScroll {
        HStack(spacing: 8) {
          ForEach(options, id: \.self) { option in
            FilterChipSize(width: width) {
              FilterChip(isSelected: selection == option) {
                selection = option
              } label: {
                label(option)
              }
            }
            .id(option)
          }
        }
      }
      .scrollIndicators(.hidden)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(name)
      .onChange(of: groups, initial: true) {
        proxy.scrollTo(selection, anchor: .center)
      }
      .layoutCellControl("chips")
      .onGeometryChange(for: CGFloat.self) {
        $0.size.width
      } action: {
        width = $0
      }
      .onChange(of: width) {
        proxy.scrollTo(selection, anchor: .center)
      }
      .onChange(of: selection) {
        if accessibilityReduceMotion {
          proxy.scrollTo(selection, anchor: .center)
        } else {
          withAnimation {
            proxy.scrollTo(selection, anchor: .center)
          }
        }
      }
    }
  }

  private var options: [ID?] {
    [nil] + groups.map(Optional.some)
  }
}

/// Measure the full height at the width between fades, even in an unbounded scroll view.
private struct FilterChipSize: Layout {
  let width: CGFloat

  private var proposal: ProposedViewSize {
    ProposedViewSize(
      width: width > 0 ? width - 2 * horizontalScrollFade(for: width) : nil, height: nil)
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    subviews[0].sizeThatFits(self.proposal)
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews[0].place(at: bounds.origin, proposal: self.proposal)
  }
}

private struct FilterChip<Label: View>: View {
  let isSelected: Bool
  let select: () -> Void
  @ViewBuilder let label: Label

  var body: some View {
    Button(action: select) {
      HStack(spacing: 6) {
        if isSelected {
          Image(systemName: "checkmark")
            .accessibilityHidden(true)
        }
        label
      }
    }
    .buttonStyle(.outline)
    .accessibilityAddTraits(isSelected ? .isSelected : [])
    .controlSize(.small)
  }
}
