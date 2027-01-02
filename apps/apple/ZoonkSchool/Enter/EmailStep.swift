import SwiftUI

/// An adult's email, and the ways that aren't an adult's. An invitation's code opens the web's page.
struct EmailStep: View {
  @Bindable var flow: EnterFlow
  @FocusState private var isFocused: Bool

  var body: some View {
    QuestionPage(
      String(localized: "Log in or create an account", table: "Enter"),
      art: .drawing { side in
        AnyView(
          Image(.zoonkMark).resizable().renderingMode(.template).scaledToFit()
            .foregroundStyle(Color(.foreground))
            .frame(width: side / 2)
            .accessibilityHidden(true))
      }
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
      .frame(maxWidth: 400)

      VStack(spacing: 12) {
        Doors {
          Door(String(localized: "I’m a student", table: "Enter"), kind: .loginCode) {
            flow.go(flow.studentStart)
          }
          Door(String(localized: "I’m a parent or guardian", table: "Enter"), kind: .home) {
            flow.go(.familyAddress)
          }
        }
        .centered()

        WebPageButton(
          words: Text("I have an invitation", tableName: "Enter"), page: WebAddress.school("join")
        )
        .buttonStyle(.ghost)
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
