import LocalAuthentication
import SwiftUI

/// The last step of signing up: a passkey for the new account.
struct PasskeyOfferView: View {
  @Environment(PasskeysStore.self) private var passkeys
  @State private var creating = VisitRequest<PasskeyChangeEnd>()
  @State private var prompt = PasskeyPrompt()

  let finish: () -> Void

  var body: some View {
    ScrollView {
      VStack(spacing: 24) {
        AccountHero(
          title: title, symbol: symbol,
          description: Text(
            "Use your face, fingerprint or screen lock.", tableName: "Account",
            comment:
              "Under “Log in faster next time”, telling the learner how: with a passkey, right after signing up. A sentence that addresses them."
          ))

        VStack(spacing: 8) {
          BusyButton(isBusy: creating.isRunning) {
            creating.run { [passkeys, prompt] in
              await passkeys.make(.add, with: prompt)
            } then: { end in
              if end == .done {
                finish()
              }
            }
          } label: {
            Text("Create passkey", tableName: "Account")
          }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)

          Button(action: finish) {
            Text("Skip", tableName: "Account")
          }
          .buttonStyle(.ghost)

          if didFail {
            FailureLine(
              message: LocalizedStringResource(
                "That didn’t work. Try again, or add one later in your settings.",
                table: "Account"),
              reports: .change
            )
            .typeStyle(.note)
            .multilineTextAlignment(.center)
          }
        }
        .controlSize(.large)
        .buttonSizing(.flexible)
        .frame(maxWidth: authenticationButtonMaximumWidth)
      }
      .frame(maxWidth: 480)
      .listRowEdges()
      .padding(.vertical, 24)
      .frame(maxWidth: .infinity)
    }
    .barTitleAfterHero(title)
    .presents(from: prompt.presenter)
    .onVisitEnd { creating.leave() }
  }

  private var didFail: Bool {
    switch creating.outcome {
    case .done, .dropped, nil: false
    case .codeNeeded, .failed, .unconfirmed: true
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
