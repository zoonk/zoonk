import SwiftUI

/// Main's `SelectRow`: a row's mark and title, the picked option's name, and the up-down chevron
/// in the chevron's slot. The whole row opens the options.
struct SettingPicker<Value: Hashable, Options: View>: View {
  let title: Text
  let systemImage: String
  let selection: Binding<Value>
  let shown: Text
  @ViewBuilder let options: Options

  var body: some View {
    Menu {
      Picker(selection: selection) {
        options
      } label: {
        title
      }
      .pickerStyle(.inline)
    } label: {
      ListRow(title) {
        Image(systemName: systemImage)
      } trailing: {
        shown
      }
      .disclosureSelect()
    }
    .buttonStyle(.plain)
    .accessibilityRepresentation {
      Picker(selection: selection) {
        options
      } label: {
        title
      }
    }
  }
}
