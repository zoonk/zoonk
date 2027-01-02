import SwiftUI

extension View {
  /// The feedback form, its store kept with the screen that opens it: unfolding iPhone Duo makes
  /// the sheet's content again, which would lose a half-written message or a send in flight.
  func feedbackSheet(
    isPresented: Binding<Bool>, context: FeedbackContext, isReport: Bool = false
  ) -> some View {
    modifier(
      FeedbackSheetPresenter(
        isPresented: isPresented, context: context, isReport: isReport, isHelp: false))
  }

  func reportProblemSheet(_ target: Binding<FeedbackContext?>) -> some View {
    modifier(
      FeedbackSheetPresenter(
        isPresented: Binding {
          target.wrappedValue != nil
        } set: { shown in
          if !shown { target.wrappedValue = nil }
        },
        context: target.wrappedValue, isReport: true, isHelp: false))
  }

  /// Settings' Help: the learner says whether it's a question, a problem or an idea, and finds
  /// where Zoonk posts.
  func helpSheet(isPresented: Binding<Bool>) -> some View {
    modifier(
      FeedbackSheetPresenter(
        isPresented: isPresented, context: FeedbackContext(screen: "support"), isReport: false,
        isHelp: true))
  }
}

private struct FeedbackSheetPresenter: ViewModifier {
  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var learner
  @Binding var isPresented: Bool
  let context: FeedbackContext?
  let isReport: Bool
  let isHelp: Bool

  @State private var store: FeedbackFormStore?

  func body(content: Content) -> some View {
    content
      .onChange(of: isPresented, initial: true) { _, isShown in
        store =
          isShown
          ? FeedbackFormStore(
            api: FeedbackAPI.live(), context: context, session: session, learner: learner,
            asksTopic: isHelp)
          : nil
        if context?.reportType == .birthYear {
          store?.message = String(
            localized: "I gave the wrong birth year. Can you clear it?", table: "Feedback",
            comment: "A request for help, without the year itself.")
        }
      }
      .presentsSheet(item: $store, onDismiss: dismissed, content: form)
  }

  private func dismissed() {
    isPresented = false
  }

  private func form(_ store: FeedbackFormStore) -> some View {
    LearnerFeedbackForm(store: store, isReport: isReport)
      .zoonkSheet()
  }
}

struct FeedbackSheet: View {
  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var learner

  let api: any FeedbackAPIClient
  var context: FeedbackContext?

  var body: some View {
    OwnedFeedbackForm(
      store: FeedbackFormStore(api: api, context: context, session: session, learner: learner))
  }
}

private struct OwnedFeedbackForm: View {
  @State var store: FeedbackFormStore

  var body: some View {
    LearnerFeedbackForm(store: store, isReport: false)
  }
}

private struct LearnerFeedbackForm: View {
  let store: FeedbackFormStore
  let isReport: Bool

  var body: some View {
    FeedbackForm(store: store, isReport: isReport) {
      Section {
        FollowZoonkRow()
      }
    }
  }
}

extension FeedbackFormStore {
  /// Only a visitor or a guest, whose account has no real email, types an email to be answered at.
  convenience init(
    api: any FeedbackAPIClient, context: FeedbackContext?, session: SessionStore,
    learner: LearnerSummaryStore, asksTopic: Bool = false
  ) {
    self.init(
      api: api, context: context,
      defaultEmail: learner.summary.value?.identity.isAnonymous == true
        ? nil : session.account?.user.email,
      token: session.authenticatedSession?.bearerToken, asksTopic: asksTopic,
      initialMessage: context?.reportType == .saveFailure
        ? String(localized: "I couldn’t save my answers.", table: "Feedback") : "")
  }
}
