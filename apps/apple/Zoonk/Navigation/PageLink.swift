import SwiftUI

/// A grid's blocks share one list row, which a `NavigationLink` inside would turn into a link from
/// edge to edge, so there it's a button drawn as `RowLink`.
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
        label
          .frame(maxWidth: .infinity, alignment: .leading)
          .disclosureChevron()
          .paddedAsDividedRow()
      }
      .padsItselfAsDividedRow()
    } else {
      RowLink(value: route) {
        label
      }
    }
  }
}
