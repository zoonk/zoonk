import SwiftUI

/// A `NavigationLink` row draws its own; a button row that opens somewhere draws this one. A row
/// that shows what's under it passes `foldIsOpen`, as main's `FoldChevron`: down, turned up while
/// what it shows is open.
struct DisclosureChevron: View {
  /// UIKit's list sets its disclosure glyph's ink 2.33pt in from the content's end (iOS 27.2),
  /// where this glyph's own ink stops 0.67pt in: so both chevrons share one column.
  @ScaledMetric(relativeTo: .body) private var systemInset = 5.0 / 3
  @ScaledMetric(relativeTo: .body) private var slot = 16.5

  @ScaledMetric(relativeTo: .body) private var foldSlot = MarkColumnMetrics.width

  var foldIsOpen: Bool?
  /// Unseen, holding a sibling row's chevron column (`ListRowTrailing`).
  var holdsRoom = false

  var body: some View {
    Group {
      if let foldIsOpen {
        Image(systemName: "chevron.down")
          .rotationEffect(.degrees(foldIsOpen ? 180 : 0))
          .typeStyle(.meta.weight(.semibold))
          .foregroundStyle(.faint)
          .frame(width: foldSlot, alignment: .trailing)
      } else {
        Image(systemName: "chevron.forward")
          .font(.body.weight(.semibold))
          .foregroundStyle(Color(.tertiaryLabel))
          .padding(.trailing, systemInset)
          .frame(width: slot, alignment: .trailing)
      }
    }
    .imageScale(.small)
    .opacity(holdsRoom ? 0 : 1)
    .accessibilityHidden(true)
    .layoutPart(holdsRoom ? .holder : .end)
  }
}

extension View {
  /// A button row drawn like a `NavigationLink`: the content, then the chevron. The whole row
  /// takes the tap, as a list's does; a plain button in a grid's block would take it only on its
  /// words.
  func disclosureChevron() -> some View {
    HStack(spacing: 12) {
      self.environment(\.rowHasChevron, true)
      DisclosureChevron()
    }
    .contentShape(.rect)
  }

  /// A button row that starts something new, as main's `RowPlus`: the plus in the chevron's slot,
  /// so the row doesn't read as one more of the items listed under it.
  func disclosurePlus() -> some View {
    HStack(spacing: 12) {
      self.environment(\.rowHasChevron, true)
      DisclosureMark()
    }
    .contentShape(.rect)
  }

  /// A row that opens its options, as main's `SelectRow`: the up-down chevron in the chevron's
  /// slot.
  func disclosureSelect() -> some View {
    HStack(spacing: 12) {
      self.environment(\.rowHasChevron, true)
      DisclosureMark(symbol: "chevron.up.chevron.down")
    }
    .contentShape(.rect)
  }

  /// A row that's locked: the lock in the chevron's slot, as main's locked path rows.
  func disclosureLock() -> some View {
    HStack(spacing: 12) {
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

  @ScaledMetric(relativeTo: .body) private var systemInset = 5.0 / 3
  @ScaledMetric(relativeTo: .body) private var slot = 16.5

  var body: some View {
    Image(systemName: symbol)
      .font(.body.weight(.semibold))
      .imageScale(.small)
      .foregroundStyle(Color(.tertiaryLabel))
      .padding(.trailing, systemInset)
      .frame(width: slot, alignment: .trailing)
      .accessibilityHidden(true)
      .layoutPart(.end)
  }
}
