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
      SettingRowLabel(title: title, systemImage: systemImage, value: shown)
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

struct SettingRowLabel: View {
  let title: Text
  let systemImage: String
  let value: Text

  var body: some View {
    ViewThatFits(in: .horizontal) {
      ListRow(title) {
        RowSymbol(systemImage)
      } trailing: {
        value.typeStyle(.meta.monospacedDigit())
      }

      ListRow(title, description: value.monospacedDigit()) {
        RowSymbol(systemImage)
      }
    }
  }
}
