import SwiftUI

/// A family who opened the app by themselves: what their school has for them. The answer never says
/// whether a school has it.
struct FamilyAddressStep: View {
  @Bindable var flow: EnterFlow

  private var title: LocalizedStringResource {
    flow.takesPhones
      ? LocalizedStringResource(
        "Which email or phone does the school have for you?", table: "Enter")
      : LocalizedStringResource("Which email does the school have for you?", table: "Enter")
  }

  var body: some View {
    AddressStep(
      title: title, kind: .home, address: $flow.address,
      problemWords: flow.problem == .invalidAddress && flow.takesPhones
        ? LocalizedStringResource(
          "Write an email address, or a phone with its area code.", table: "Enter") : nil,
      flow: flow, send: flow.sendFamilyCode
    )
    .task { await flow.readFamilyDoor() }
  }
}

/// What a school wrote for somebody, and a code sent there.
struct AddressStep: View {
  let title: LocalizedStringResource
  let kind: PictureKind
  @Binding var address: String
  var problemWords: LocalizedStringResource?
  let flow: EnterFlow
  let send: () -> Void
  @FocusState private var isFocused: Bool

  var body: some View {
    QuestionPage(title, kind: kind) {
      VStack(alignment: .leading, spacing: 12) {
        AddressField(
          text: $address, title: title, showsTitle: false, isWrong: flow.problem != nil,
          keyboard: .emailAddress, content: .emailAddress, isFocused: $isFocused, submit: send)
        ProblemLine(problem: flow.problem, words: problemWords)
      }
    }
    .bottomBar {
      BusyButton(isBusy: flow.isBusy, action: send) {
        Text("Send me a code", tableName: "Enter")
      }
      .buttonStyle(.mainAction)
      .disabled(address.isEmpty)
    }
    .onAppear { isFocused = true }
  }
}

/// Whoever a message was forwarded to stays at the message: the rest asks for a code, sent to where
/// the message went.
struct FamilyLinkStep: View {
  let flow: EnterFlow

  var body: some View {
    QuestionPage(
      LocalizedStringResource("See all your children in one place", table: "Enter"), kind: .home
    ) {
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
      TypedCodeStep(address: typed, flow: flow)
    }
  }
}

/// The code sent to an address somebody typed, which is never said to be anybody's.
struct TypedCodeStep: View {
  let address: String
  let flow: EnterFlow

  var body: some View {
    QuestionPage(LocalizedStringResource("Type your code", table: "Enter"), kind: .message) {
      if flow.problem?.takesAnother != false {
        Text("If your school has \(address), a code is on its way there.", tableName: "Enter")
          .typeStyle(.body)
          .multilineTextAlignment(.center)
      }

      CodeEntry(
        label: LocalizedStringResource("Your code", table: "Enter"), sendsAgain: true, flow: flow)
    }
  }
}

/// The code is right, and an adult is signed in here: the children may be theirs.
struct FamilyAccountStep: View {
  let name: String
  let flow: EnterFlow

  var body: some View {
    QuestionPage(
      LocalizedStringResource("Are you \(name)?", table: "Enter"), kind: .school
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
    QuestionPage(
      LocalizedStringResource("You’re already here as \(name)", table: "Enter"), kind: .school
    ) {
      Text(
        "This code opens another page. If it’s yours too, ask the school to join both.",
        tableName: "Enter"
      )
      .typeStyle(.body)
      .multilineTextAlignment(.center)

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
