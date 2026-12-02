import SwiftUI

/// Main's `SwitchSettingRow`: a row's mark and title over what the switch does, the system switch
/// at its end.
struct SettingToggle: View {
  let isOn: Binding<Bool>
  let title: Text
  var description: Text?
  var systemImage: String?

  var body: some View {
    Toggle(isOn: isOn) {
      if let systemImage {
        ListRow(title, description: description) {
          RowSymbol(systemImage)
        } trailing: {
          EmptyView()
        }
      } else {
        ListRow(title, description: description)
      }
    }
    .tint(.success)
  }
}
