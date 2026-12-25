import SwiftUI

/// The web's help page, as a sheet: a message to our team, a way out of a lost phone, and where an
/// account is deleted. It's for whoever has an account.
struct HelpPage: SchoolPage {
  /// Both live with the page and not with its view, which a folding phone draws again.
  let form: FeedbackFormStore
  let leaving: VisitRequest<HelpFailure>
  let person: PersonHere

  var failureScreen: FailureScreen { .help }

  var screen: some View {
    FeedbackForm(store: form) { AccountRows(leaving: leaving, person: person) }
  }

  static func == (one: HelpPage, other: HelpPage) -> Bool { one.form === other.form }
  func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(form)) }
}

extension HelpPage {
  @MainActor
  init(person: PersonHere, email: String, dependencies: SchoolDependencies) {
    self.init(
      form: FeedbackFormStore(
        api: HelpAPI(
          client: dependencies.client, cache: dependencies.cache,
          schoolID: dependencies.sessions.here.school?.id),
        context: FeedbackContext(screen: "schoolHelp"), defaultEmail: email, asksTopic: true),
      leaving: VisitRequest(), person: person)
  }
}

enum HelpFailure {
  case notLeft
}

private struct AccountRows: View {
  @Environment(SchoolSessions.self) private var sessions
  @Environment(\.openURL) private var openURL

  let leaving: VisitRequest<HelpFailure>
  let person: PersonHere

  @State private var asksToLeave = false
  @State private var isSending = false

  var body: some View {
    Section {
      BusyButton(isBusy: isSending || leaving.isRunning, isRow: true) {
        asksToLeave = true
      } label: {
        ListRow(Text("Log out everywhere", tableName: "Places")) {
          RowSymbol("rectangle.portrait.and.arrow.right")
        } trailing: {
          EmptyView()
        }
      }
      .foregroundStyle(.primary)
      .alert(Text("Log out everywhere?", tableName: "Places"), isPresented: $asksToLeave) {
        Button(role: .cancel) {
        } label: {
          Text("Cancel", tableName: "Places")
        }
        Button {
          isSending = true
        } label: {
          Text("Log out", tableName: "Places")
        }
      } message: {
        Text("On every phone and computer, this one too.", tableName: "Places")
      }
      .sendsFirst(of: person, isAsked: $isSending, thenLeaves: leave)

      if leaving.outcome == .notLeft {
        FailureLine(
          message: LocalizedStringResource(
            "We couldn’t log you out. Check your connection and try again.", table: "Places"),
          systemImage: "exclamationmark.triangle", reports: .change
        )
        .rowInsets(.top, 0)
        .listRowSeparator(.hidden, edges: .top)
      }

      if let deletion {
        Button {
          openURL(deletion)
        } label: {
          ListRow(Text("Delete account", tableName: "Places")) {
            RowSymbol("trash")
          } trailing: {
            Image(systemName: "arrow.up.right.square")
              .foregroundStyle(.mutedForeground)
          }
        }
        .foregroundStyle(.primary)
        .accessibilityRemoveTraits(.isButton)
        .accessibilityAddTraits(.isLink)
      }
    }
  }

  /// An account is a learner's too, and is deleted where theirs is.
  private var deletion: URL? {
    let language = Locale.appLanguage.language.languageCode?.identifier ?? "en"
    return URL(
      string:
        "https://www.zoonk.com\(language == "en" ? "" : "/\(language)")/settings/privacy")
  }

  /// Nobody is out before the school heard it: on a lost phone, what wasn't heard ended nothing.
  private func leave() {
    leaving.run {
      do {
        try await sessions.signOutEverywhere(person)
        return nil
      } catch {
        return .notLeft
      }
    }
  }
}
