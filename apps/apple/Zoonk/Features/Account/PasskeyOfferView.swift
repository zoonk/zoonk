import LocalAuthentication
import SwiftUI

/// The last step of signing up: a passkey for the new account.
struct PasskeyOfferView: View {
  @Environment(PasskeysStore.self) private var passkeys
  @State private var creating = VisitRequest<PasskeyChangeEnd>()
  @State private var prompt = PasskeyPrompt()

  let finish: () -> Void

  var body: some View {
    CenteredPage(hasNote: failure != nil) {
      AccountHero(
        title: title, symbol: symbol,
        description: Text(
          "Use your face, fingerprint or screen lock.", tableName: "Account",
          comment:
            "Under “Log in faster next time”, telling the learner how: with a passkey, right after signing up. A sentence that addresses them."
        )
      )
      .frame(maxWidth: 480)
      .listRowEdges()
      .padding(.vertical, 24)
    }
    .barTitleAfterHero(title)
    .lonePage()
    .bottomBar(note: failure) {
      Button(action: finish) {
        Text("Skip", tableName: "Account")
      }
      .quietAction()

      BusyButton(isBusy: creating.isRunning, action: create) {
        Text("Create passkey", tableName: "Account")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
    // A step of signing up fills its sheet, so its bar is a page's: Skip over the main action.
    .environment(\.isInSheet, false)
    .presents(from: prompt.presenter)
    .onVisitEnd { creating.leave() }
  }

  private func create() {
    creating.run { [passkeys, prompt] in
      await passkeys.make(.add, with: prompt)
    } then: { end in
      if end == .done {
        finish()
      }
    }
  }

  private var failure: BarNote? {
    switch creating.outcome {
    case .done, .dropped, nil: nil
    case .codeNeeded, .failed, .unconfirmed:
      BarNote(
        LocalizedStringResource(
          "That didn’t work. Try again, or add one later in your settings.", table: "Account"),
        reports: .change)
    }
  }

  private var title: String {
    String(
      localized: "Log in faster next time", table: "Account",
      comment: "A title that invites the learner, right after signing up, to set up a passkey.")
  }

  private var symbol: String {
    let context = LAContext()
    _ = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil)

    return switch context.biometryType {
    case .touchID: "touchid"
    case .opticID: "opticid"
    case .faceID, .none: "faceid"
    @unknown default: "faceid"
    }
  }
}

/// The mark and the title that head the account screens with buttons and no list.
struct AccountHero: View {
  let title: String
  let symbol: String
  var description: Text?

  var body: some View {
    VStack(spacing: 8) {
      Image(systemName: symbol)
        .typeStyle(.heroTitle.weight(.regular).symbol())
        .imageScale(.large)
        .symbolRenderingMode(.hierarchical)
        .foregroundStyle(.tint)
        .accessibilityHidden(true)

      Text(title)
        .typeStyle(.section)
        .accessibilityAddTraits(.isHeader)
        .heroTitle()

      description?
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
    }
    .multilineTextAlignment(.center)
  }
}
