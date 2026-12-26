import SwiftUI

/// A family who opened the app by themselves: what their school has for them. The answer never says
/// whether a school has it.
struct FamilyAddressStep: View {
  @Bindable var flow: EnterFlow
  @FocusState private var isFocused: Bool

  private var title: LocalizedStringResource {
    flow.takesPhones
      ? LocalizedStringResource(
        "Which email or phone does the school have for you?", table: "Enter")
      : LocalizedStringResource("Which email does the school have for you?", table: "Enter")
  }

  var body: some View {
    StepPage(title) {
      VStack(alignment: .leading, spacing: 12) {
        AddressField(
          text: $flow.address, title: title, showsTitle: false, isWrong: flow.problem != nil,
          keyboard: .emailAddress, content: .emailAddress, isFocused: $isFocused,
          submit: flow.sendFamilyCode)
        ProblemLine(
          problem: flow.problem,
          words: flow.problem == .invalidAddress && flow.takesPhones
            ? LocalizedStringResource(
              "Write an email address, or a phone with its area code.", table: "Enter") : nil)
      }
    }
    .bottomBar {
      BusyButton(isBusy: flow.isBusy, action: flow.sendFamilyCode) {
        Text("Send me a code", tableName: "Enter")
      }
      .buttonStyle(.mainAction)
      .disabled(flow.address.isEmpty)
    }
    .task { await flow.readFamilyDoor() }
    .onAppear { isFocused = true }
  }
}

/// Whoever a message was forwarded to stays at the message: the rest asks for a code, sent to where
/// the message went.
struct FamilyLinkStep: View {
  let flow: EnterFlow

  var body: some View {
    StepPage(LocalizedStringResource("See all your children in one place", table: "Enter")) {
      ProblemLine(problem: flow.problem)
    }
    .bottomBar {
      if flow.problem?.takesAnother != false {
        BusyButton(isBusy: flow.isBusy, action: flow.sendFamilyCode) {
          Text("Send me a code", tableName: "Enter")
        }
        .buttonStyle(.mainAction)
      }
    }
  }
}

struct FamilyCodeStep: View {
  let address: FamilyAddress
  let sentTo: String?
  let flow: EnterFlow

  var body: some View {
    switch address {
    case .link:
      SentCodeStep(
        title: LocalizedStringResource("Type the code we sent to \(sentTo ?? "")", table: "Enter"),
        flow: flow)
    case .typed(let typed, _):
      StepPage(LocalizedStringResource("Type your code", table: "Enter")) {
        if flow.problem?.takesAnother != false {
          Text("If your school has \(typed), a code is on its way there.", tableName: "Enter")
            .typeStyle(.body)
        }

        CodeEntry(
          label: LocalizedStringResource("Your code", table: "Enter"), sendsAgain: true, flow: flow)
      }
    }
  }
}

/// The code is right, and an adult is signed in here: the children may be theirs.
struct FamilyAccountStep: View {
  let name: String
  let flow: EnterFlow

  var body: some View {
    StepPage(
      LocalizedStringResource("Are you \(name)?", table: "Enter")
    ) {
      ProblemLine(problem: flow.problem)
    }
    .bottomBar {
      Button(action: flow.notMe) { Text("That’s not me", tableName: "Enter") }
        .buttonStyle(.outline)
        .disabled(flow.isBusy)
      BusyButton(isBusy: flow.isBusy, action: flow.joinAccount) {
        Text(
          "Yes", tableName: "Enter", comment: "[pass-option] An answer to a question on the screen."
        )
      }
      .buttonStyle(.mainAction)
    }
  }
}

/// The school has whoever is signed in as somebody else already, so the page opens without them.
struct OtherPersonStep: View {
  let name: String
  let flow: EnterFlow
  let close: (() -> Void)?

  var body: some View {
    StepPage(LocalizedStringResource("You’re already here as \(name)", table: "Enter")) {
      Text(
        "This code opens another page. If it’s yours too, ask the school to join both.",
        tableName: "Enter"
      )
      .typeStyle(.body)

      if let problem = flow.problem { ProblemLine(problem: problem) }
    }
    .bottomBar {
      if let close {
        Button(action: close) { Text("Stay logged in", tableName: "Enter") }
          .buttonStyle(.outline)
      }
      BusyButton(isBusy: flow.isBusy, action: flow.notMe) {
        Text("Log out and open it", tableName: "Enter")
      }
      .buttonStyle(.mainAction)
    }
  }
}
