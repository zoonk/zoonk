import SwiftUI

/// Main's `SwitchSettingRow`: a row's mark and title over what the switch does, the system switch
/// at its end, or under the words once the row stacks at the largest text sizes.
struct SettingToggle: View {
  @Environment(\.stacksContent) private var isStacked

  let isOn: Binding<Bool>
  let title: Text
  var description: Text?
  var systemImage: String?

  var body: some View {
    ListRow(
      title, description: description, valuePart: isStacked ? .glyphs : .declared,
      hasMark: systemImage != nil
    ) {
      if let systemImage {
        RowSymbol(systemImage)
      }
    } trailing: {
      if isStacked {
        toggle
      } else {
        toggle
          .layoutPart(.end, words: false)
      }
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

  private var toggle: some View {
    Toggle(isOn: isOn) { title }
      .labelsHidden()
      .tint(Color(.foreground))
  }
}
