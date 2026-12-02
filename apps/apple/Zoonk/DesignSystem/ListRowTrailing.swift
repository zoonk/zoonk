import SwiftUI

extension EnvironmentValues {
  @Entry fileprivate var rowTrailingGroup: Namespace.ID?
  @Entry fileprivate var rowTrailingChevronGroups: Set<Namespace.ID> = []
  @Entry var rowHasChevron = false
}

/// The groups that hold a row with a chevron. It's all that's read back: a row's room never is,
/// so the column a row keeps can't change what the rows report.
private struct RowChevronGroups: PreferenceKey {
  static var defaultValue: Set<Namespace.ID> { [] }

  static func reduce(value: inout Set<Namespace.ID>, nextValue: () -> Set<Namespace.ID>) {
    value.formUnion(nextValue())
  }
}

struct ListRowTrailingScope: ViewModifier {
  @Namespace private var block

  func body(content: Content) -> some View {
    content.environment(\.rowTrailingGroup, block)
  }
}

struct ListRowTrailingHost: ViewModifier {
  @State private var chevronGroups: Set<Namespace.ID> = []

  func body(content: Content) -> some View {
    content
      .environment(\.rowTrailingChevronGroups, chevronGroups)
      .onPreferenceChange(RowChevronGroups.self) {
        chevronGroups = $0
      }
  }
}

/// Native links and custom disclosures take the chevron's column from the row's content. A sibling
/// without one keeps that same column, holding the chevron unseen as main's `ListRowChevronSpace`
/// does; a group with no disclosure keeps its full width.
struct ListRowTrailing: ViewModifier {
  @Environment(\.rowTrailingGroup) private var group
  @Environment(\.rowTrailingChevronGroups) private var chevronGroups
  @Environment(\.rowHasChevron) private var customChevron
  @Environment(\.navigationLinkIndicatorVisibility) private var nativeChevron
  @Environment(\.stacksContent) private var isStacked

  func body(content: Content) -> some View {
    let hasChevron = customChevron || nativeChevron == .visible
    let keepsColumn = !isStacked && !hasChevron && group.map(chevronGroups.contains) == true

    HStack(spacing: 12) {
      content

      if keepsColumn {
        DisclosureChevron(holdsRoom: true)
      }
    }
    .preference(
      key: RowChevronGroups.self,
      value: hasChevron && !isStacked ? Set([group].compactMap(\.self)) : [])
  }
}
