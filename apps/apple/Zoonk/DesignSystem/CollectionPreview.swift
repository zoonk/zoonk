import SwiftUI

struct CollectionPreview: View {
  enum Kind { case lessons, toFix, fixed }
  let kind: Kind
  @ViewBuilder let description: Text

  var body: some View {
    VStack(alignment: .leading, spacing: 32) {
      description
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      HStack(spacing: 16) {
        Image(systemName: kind == .lessons ? "book" : "book.closed")
          .resizable()
          .scaledToFit()
          .frame(width: 32, height: 32)
          .foregroundStyle(kind == .toFix ? Color.mutedForeground : .success)
          .frame(width: 64, height: 64)
          .background(kind == .toFix ? Color.muted : Color.success.opacity(0.1), in: Circle())
          .overlay(alignment: .bottomTrailing) {
            Image(systemName: kind == .toFix ? "xmark" : "checkmark")
              .font(.system(size: 14, weight: .semibold))
              .foregroundStyle(kind == .toFix ? Color.destructive : .success)
              .frame(width: 24, height: 24)
              .background(.background, in: Circle())
          }
          .accessibilityHidden(true)
        Text(0, format: .number)
          .typeStyle(.momentReadout)
      }
    }
    .listRowBackground(Color.clear)
    .listRowSeparator(.hidden)
  }
}
