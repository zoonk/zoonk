import SwiftUI

/// An adult's email, and the ways that aren't an adult's.
struct EmailStep: View {
  @Bindable var flow: EnterFlow
  @FocusState private var isFocused: Bool

  var body: some View {
    StepPage(
      LocalizedStringResource("Log in or create an account", table: "Enter"), isCentered: true,
      showsMark: true
    ) {
      VStack(alignment: .leading, spacing: 12) {
        AddressField(
          text: $flow.email, title: LocalizedStringResource("Email", table: "Enter"),
          prompt: LabeledTextField.emailPrompt, isWrong: flow.problem != nil,
          keyboard: .emailAddress, content: .emailAddress, isFocused: $isFocused,
          submit: flow.sendEmailCode)

        if let problem = flow.problem { ProblemLine(problem: problem) }

        BusyButton(isBusy: flow.isBusy, action: flow.sendEmailCode) {
          Text("Continue", tableName: "Enter")
        }
        .buttonStyle(.mainAction)
        .disabled(flow.email.isEmpty)
        .controlSize(.large)
        .buttonSizing(.flexible)
      }

      WayRows {
        WayRow(symbol: "key", title: LocalizedStringResource("I’m a student", table: "Enter")) {
          flow.go(flow.studentStart)
        }
        WayRow(
          symbol: "person.2",
          title: LocalizedStringResource("I’m a parent or guardian", table: "Enter")
        ) {
          flow.go(.familyAddress)
        }
      }
    }
  }
}

/// A labeled field for an address, its border red while the last one was refused.
struct AddressField: View {
  @Binding var text: String
  let title: LocalizedStringResource
  var prompt: Text?
  var showsTitle = true
  let isWrong: Bool
  let keyboard: UIKeyboardType
  let content: UITextContentType
  let isFocused: FocusState<Bool>.Binding
  let submit: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if showsTitle {
        Text(title)
          .typeStyle(.rowTitle)
          .accessibilityHidden(true)
      }

      // Without a prompt of its own the field would show its name in the box, under the same words.
      LabeledTextField(text: $text, prompt: prompt ?? Text(verbatim: " ")) { Text(title) }
        .textInputAutocapitalization(.never)
        .autocorrectionDisabled()
        .keyboardType(keyboard)
        .textContentType(content)
        .submitLabel(.continue)
        .focused(isFocused)
        .onSubmit(submit)
        .typeStyle(.body)
        .fieldBorder(isFocused: isFocused.wrappedValue, isInvalid: isWrong)
    }
  }
}
