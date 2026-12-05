import SwiftUI

/// A grid's blocks share one list row, which a `NavigationLink` inside would turn into a link from
/// edge to edge. Both kinds of link use the same chevron column as folds and sheet rows.
struct PageLink<Label: View>: View {
  @Environment(\.isGridBlock) private var isGridBlock
  @Environment(AppRouter.self) private var router

  let route: AppRoute
  @ViewBuilder let label: Label

  var body: some View {
    if isGridBlock {
      Button {
        router.open(route)
      } label: {
        row
      }
      .padsItselfAsDividedRow()
    } else {
      NavigationLink(value: route) {
        row
      }
      .navigationLinkIndicatorVisibility(.hidden)
    }
  }

  private var row: some View {
    label
      .frame(maxWidth: .infinity, alignment: .leading)
      .disclosureChevron()
      .paddedAsDividedRow()
  }
}
