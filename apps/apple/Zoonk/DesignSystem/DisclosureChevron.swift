import SwiftUI

/// A `NavigationLink` row draws its own; a button row that opens somewhere draws this one. A row
/// that shows what's under it passes `foldIsOpen`, as main's `FoldChevron`: down, turned up while
/// what it shows is open.
struct DisclosureChevron: View {
  var foldIsOpen: Bool?
  /// Unseen, holding a sibling row's chevron column (`ListRowTrailing`).
  var holdsRoom = false

  var body: some View {
    DisclosureMark(
      symbol: foldIsOpen == nil ? "chevron.forward" : "chevron.down", holdsRoom: holdsRoom,
      isOpen: foldIsOpen == true)
  }
}

extension View {
  /// A button row drawn like a `NavigationLink`: the content, then the chevron. The whole row
  /// takes the tap, as a list's does; a plain button in a grid's block would take it only on its
  /// words.
  func disclosureChevron(isBusy: Bool = false) -> some View {
    HStack(spacing: MarkColumnMetrics.gap) {
      self.environment(\.rowHasChevron, true)
      DisclosureChevron()
        .coveredBySpinner(isBusy, alignment: .trailing)
    }
    .contentShape(.rect)
  }

  /// A button row that starts something new, as main's `RowPlus`: the plus in the chevron's slot,
  /// so the row doesn't read as one more of the items listed under it.
  func disclosurePlus() -> some View {
    HStack(spacing: MarkColumnMetrics.gap) {
      self.environment(\.rowHasChevron, true)
      DisclosureMark()
    }
    .contentShape(.rect)
  }

  /// A row that opens its options, as main's `SelectRow`: the up-down chevron in the chevron's
  /// slot.
  func disclosureSelect() -> some View {
    HStack(spacing: MarkColumnMetrics.gap) {
      self.environment(\.rowHasChevron, true)
      DisclosureMark(symbol: "chevron.up.chevron.down")
    }
    .contentShape(.rect)
  }

  /// A row that's locked: the lock in the chevron's slot, as main's locked path rows.
  func disclosureLock() -> some View {
    HStack(spacing: MarkColumnMetrics.gap) {
      self.environment(\.rowHasChevron, true)
      DisclosureMark(symbol: "lock")
    }
    .contentShape(.rect)
  }
}

/// The plus that ends a row starting something new, or the lock on one that opens what it needs,
/// drawn as `DisclosureChevron` is.
struct DisclosureMark: View {
  var symbol = "plus"
  var holdsRoom = false
  var isOpen = false

  @ScaledMetric(relativeTo: .body) private var slot = MarkColumnMetrics.width

  var body: some View {
    Image(systemName: symbol)
      .rotationEffect(.degrees(isOpen ? 180 : 0))
      .typeStyle(.meta.weight(.semibold))
      .imageScale(.small)
      .foregroundStyle(.faint)
      .frame(width: slot, alignment: .trailing)
      .opacity(holdsRoom ? 0 : 1)
      .accessibilityHidden(true)
      .layoutPart(holdsRoom ? .holder : .end)
  }
}
