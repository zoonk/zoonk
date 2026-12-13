import SwiftUI

extension EnvironmentValues {
  @Entry fileprivate var keepsChevronColumn = false
  @Entry var rowHasChevron = false
}

extension View {
  /// Main's `ListRowChevronSpace` for every row in here: a row that opens nothing keeps the
  /// chevron's column, unseen, so its value ends where a sibling's that opens somewhere does. Say
  /// it where the rows mix the two, as main's screens do. A list's rows can't report their own
  /// chevrons to it, so the screen that knows says so.
  func keepsChevronColumn(_ keeps: Bool = true) -> some View {
    environment(\.keepsChevronColumn, keeps)
  }
}

/// Native links and custom disclosures take the chevron's column from the row's content. In a group
/// that keeps the column (`keepsChevronColumn()`), a row without one holds it unseen.
struct ListRowTrailing: ViewModifier {
  @Environment(\.keepsChevronColumn) private var keepsColumn
  @Environment(\.rowHasChevron) private var hasChevron
  @Environment(\.stacksContent) private var isStacked

  func body(content: Content) -> some View {
    HStack(spacing: 12) {
      content

      if keepsColumn, !isStacked, !hasChevron {
        DisclosureChevron(holdsRoom: true)
      }
    }
  }
}
