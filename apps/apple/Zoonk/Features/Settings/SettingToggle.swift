import SwiftUI

/// Main's `SwitchSettingRow`: a row's mark and title over what the switch does, the system switch
/// at its end.
struct SettingToggle: View {
  let isOn: Binding<Bool>
  let title: Text
  var description: Text?
  var systemImage: String?

  var body: some View {
    ListRow(title, description: description, valuePart: .declared, hasMark: systemImage != nil) {
      if let systemImage {
        RowSymbol(systemImage)
      }
    } trailing: {
      Toggle(isOn: isOn) { title }
        .labelsHidden()
        .tint(.success)
        .layoutPart(.end, words: false)
    }
    .accessibilityRepresentation {
      Toggle(isOn: isOn) {
        VStack(alignment: .leading) {
          title
          if let description { description }
        }
      }
    }
  }
}
