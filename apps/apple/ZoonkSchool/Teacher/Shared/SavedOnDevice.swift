import SwiftUI

/// Shown only while something is on this device and nowhere else.
struct SavedOnDevice: View {
  var body: some View {
    Label {
      Text(words)
    } icon: {
      Image(systemName: "icloud.slash")
        .foregroundStyle(.mutedForeground)
    }
    .typeStyle(.rowTitle)
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .background(.muted, in: .rect(cornerRadius: Radius.lg))
    .announcesStatus(String(localized: words))
  }

  private var words: LocalizedStringResource {
    LocalizedStringResource("Saved on this device", table: "Teacher")
  }
}
