import SwiftUI

/// One thing to say over a page, with the one button that says it, or none where what's typed goes by
/// itself. What's typed stays until it's sent: only the close button, or a pull down, takes the sheet
/// away.
struct FormSheet<Content: View>: View {
  let title: Text
  let action: Text?
  var isBusy = false
  var canSend = true
  var problem: LocalizedStringResource?
  let send: () -> Void
  @ViewBuilder let content: Content

  var body: some View {
    DetailsSheet(title: title, note: problem.map { BarNote($0) }) {
      Section {
        VStack(alignment: .leading, spacing: 20) { content }
          .frame(maxWidth: .infinity, alignment: .leading)
          .listBlock()
      }
    } footer: {
      if let action {
        BusyButton(isBusy: isBusy, action: send) { action }
          .buttonStyle(.mainAction)
          .disabled(!canSend && !isBusy)
      }
    }
    .interactiveDismissDisabled(isBusy)
  }
}

/// A field of several lines, with the cursor in it as its sheet opens.
struct WordsField: View {
  @Binding var text: String
  let label: Text
  let limit: Int
  var lines = 3...8

  @State private var isFocused = false

  var body: some View {
    MultilineTextField(
      text: $text, limit: limit, lines: lines, label: label, isFocused: $isFocused
    )
    .typeStyle(.reading)
    .fieldBorder(isFocused: isFocused)
    .onAppear { isFocused = true }
  }
}

/// A field of one line under its label. `startsHere` has the cursor as its sheet opens.
struct LineField: View {
  @Binding var text: String
  let title: Text
  let limit: Int
  var startsHere = false
  var capitalization = TextInputAutocapitalization.sentences
  var keyboard = UIKeyboardType.default
  var content: UITextContentType?

  @FocusState private var isFocused: Bool

  var body: some View {
    FormField(title: title, isFocused: isFocused) {
      FittedTextInput(text: $text, limit: limit) { text, selection in
        // Its title is over it already.
        LabeledTextField(text: text, selection: selection, prompt: Text(verbatim: " ")) { title }
          .keyboardType(keyboard)
          .textContentType(content)
          .textInputAutocapitalization(capitalization)
          .autocorrectionDisabled(keyboard == .emailAddress)
          .focused($isFocused)
      }
    }
    .onAppear { if startsHere { isFocused = true } }
  }
}
