import SwiftUI

/// Reading the thread is the only request it makes on its own: an answer (paid AI) comes only after
/// the learner sends something. A `draft` suggestion waits in the composer for the learner's own
/// send, unless the tap that opened the panel already asked for it.
struct TutorThreadView<Header: View>: View {
  @Environment(TutorStore.self) private var tutor
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(SessionStore.self) private var session

  let scope: TutorScope
  var suggestions: [TutorSuggestion]?
  var placeholder: Text?
  var draft: TutorDraft?
  /// The page's own conversation (the Buddy tab): no "About…" above each question.
  var isPage = false
  /// Raised to put the cursor in the composer, as the day's "Ask" mission does.
  var composerFocus = 0
  @ViewBuilder var header: Header

  var body: some View {
    let learner = summary.summary.value

    TutorConversationView(
      conversation: tutor.conversation(scope),
      canTalk: session.authenticatedSession != nil && learner?.identity.isAnonymous != true,
      buddyName: summary.buddyDisplayName,
      suggestions: suggestions ?? scope.suggestions,
      scopeHint: scope.panelDescription,
      placeholder: placeholder ?? Text("Ask \(summary.buddyDisplayName)", tableName: "Tutor"),
      draft: draft,
      isPage: isPage,
      composerFocus: composerFocus,
      header: header)
  }
}

extension TutorThreadView where Header == EmptyView {
  init(scope: TutorScope) {
    self.init(scope: scope, header: { EmptyView() })
  }
}

/// A lazy row can disappear while the learner is still reading the conversation.
@MainActor
final class TutorCardVisit {
  @MainActor
  @Observable
  final class Saves {
    let decision = VisitRequest<MutationResult<Void>>()
    let offer = VisitRequest<Bool>()
    var accepted = false
  }

  private var turns: [String: Saves] = [:]

  subscript(turn: TutorTurn) -> Saves? {
    guard turn.planChange != nil || turn.toolOffer != nil else { return nil }
    let turnID = turn.id
    if let saves = turns[turnID] { return saves }
    let saves = Saves()
    turns[turnID] = saves
    return saves
  }

  func leave() {
    for saves in turns.values {
      saves.decision.leave()
      saves.offer.leave()
      saves.accepted = false
    }
  }
}

private struct TutorConversationView<Header: View>: View {
  let conversation: TutorConversation
  let canTalk: Bool
  let buddyName: String
  let suggestions: [TutorSuggestion]
  let scopeHint: Text
  let placeholder: Text
  let draft: TutorDraft?
  let isPage: Bool
  let composerFocus: Int
  let header: Header

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var position = ScrollPosition(idType: String.self)
  @State private var cards = TutorCardVisit()
  @State private var pendingAsk: Task<Void, Never>?

  var body: some View {
    GeometryReader { proxy in
      OpeningClock(availableAt: conversation.limit?.liftsAt) { _ in
        let canSend = conversation.canSendDraft

        messages
          .safeAreaBar(edge: .bottom) {
            if canTalk {
              VStack(spacing: 0) {
                if let failure = conversation.askFailure, !failure.isLimit {
                  FailureLine(
                    message: failure == .failed
                      ? String(
                        localized: "We couldn't send your last question. Try again.", table: "Tutor"
                      )
                      : failure.message,
                    reports: failure == .failed ? .line : nil
                  )
                  .typeStyle(.note)
                  .frame(maxWidth: .infinity, alignment: .leading)
                  .listRowEdges()
                  .barNoteOverVerdict()
                }

                TutorComposerBar(
                  conversation: conversation, buddyName: buddyName, scopeHint: scopeHint,
                  canSend: canSend,
                  availableHeight: proxy.size.height, placeholder: placeholder,
                  focusRequest: composerFocus)
              }
            }
          }
          .announcesStatus(
            conversation.isShortBreakOver ? String(localized: HelpLimit.tryAgainNow) : nil)
      }
    }
  }

  private var messages: some View {
    ScrollView {
      LazyVStack(alignment: .leading, spacing: 20) {
        header

        if canTalk {
          TutorSuggestionChips(conversation: conversation, suggestions: suggestions)
            .disabled(!conversation.canAsk)
          thread
        } else {
          signUpPrompt
        }

        if let moment = conversation.missionMoment {
          TutorMissionMoment(moment: moment)
        }

        if canTalk, let limit = conversation.limit {
          TutorLimitNotice(failure: limit)
            .id("send-notice")
        }
      }
      .frame(maxWidth: 720, alignment: .leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .scenePadding(.vertical)
      .scrollTargetLayout()
    }
    .scrollPosition($position)
    .defaultScrollAnchor(conversation.turns.isEmpty ? .top : .bottom, for: .initialOffset)
    .scrollDismissesKeyboard(.interactively)
    .onChange(of: conversation.limit, initial: true) { _, limit in
      if limit != nil { reveal("send-notice") }
    }
    .modifier(LoadsThread(thread: conversation.thread, isActive: canTalk))
    // An offer is its step's: once the learner moves on, the draft goes or changes, and an offer
    // still waiting for the thread is dropped, never sent for the step they're on now.
    .onChange(of: draft, initial: true) { _, draft in
      pendingAsk?.cancel()

      guard let draft else {
        return
      }

      if draft.sendsAtOnce {
        pendingAsk = Task { await conversation.ask(draft) }
      } else {
        conversation.prepare(draft)
      }
    }
    .onChange(of: ObjectIdentifier(conversation)) {
      cards.leave()
      cards = TutorCardVisit()
    }
    .onDisappear {
      pendingAsk?.cancel()
      cards.leave()
    }
    .onChange(of: conversation.turns.last?.id) { previous, latest in
      if previous != nil || conversation.turns.count == 1 {
        reveal(latest)
      }
    }
    .onChange(of: conversation.asking?.id) { _, asking in
      reveal(asking)

      if asking != nil {
        announcePolitely(
          String(
            localized: "Thinking…", table: "Tutor",
            comment:
              "The study buddy is writing its answer; it speaks as \"I\".")
        )
      }
    }
    .announcesStatus(conversation.missionMoment.map(TutorMissionMoment.said))
  }

  private var signUpPrompt: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text(
        "Create a free account to start the conversation.", tableName: "Tutor"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      TutorRemedyButton(failure: .signUpRequired, retry: {})
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// A question just sent moves to the top, so its answer has the room to come in under it.
  private func reveal(_ id: String?) {
    guard let id else {
      return
    }

    withAnimation(reduceMotion ? nil : .snappy) {
      position.scrollTo(id: id, anchor: .top)
    }
  }

  @ViewBuilder
  private var thread: some View {
    switch conversation.thread.state {
    case .idle, .loading:
      ProgressView()
        .frame(maxWidth: .infinity)
        .accessibilityLabel(
          Text(
            "Loading the conversation…", tableName: "Tutor"))
    case .failed:
      VStack(alignment: .leading, spacing: 12) {
        Button {
          Task { await conversation.thread.refresh() }
        } label: {
          Label {
            Text("Something went wrong. Try again.", tableName: "Tutor")
          } icon: {
            Image(systemName: "arrow.clockwise")
          }
        }
        .buttonStyle(.outline)
      }
    case .loaded, .empty:
      let turns = conversation.turns + [conversation.asking].compactMap(\.self)

      earlierMessages

      ForEach(Array(turns.enumerated()), id: \.element.id) { index, turn in
        VStack(alignment: .leading, spacing: 20) {
          if index > 0,
            !Calendar.current.isDate(turn.createdAt, inSameDayAs: turns[index - 1].createdAt)
          {
            TutorDayLabel(date: turn.createdAt)
          } else if index == 0, !Calendar.current.isDateInToday(turn.createdAt) {
            TutorDayLabel(date: turn.createdAt)
          }

          TutorTurnView(
            turn: turn, conversation: conversation, buddyName: buddyName, isPage: isPage,
            showsTopic: !turn.sharesTopic(with: index > 0 ? turns[index - 1] : nil)
          )
          .environment(cards[turn])
        }
        .id(turn.id)
      }
    }
  }

  @ViewBuilder
  private var earlierMessages: some View {
    if conversation.thread.value?.hasMore == true {
      VStack(spacing: 8) {
        if conversation.earlierFailed {
          FailureLine(
            message: LocalizedStringResource(
              "Couldn't load earlier messages. Try again.", table: "Tutor")
          )
          .typeStyle(.note)
        }

        BusyButton(isBusy: conversation.isLoadingEarlier) {
          Task { await conversation.loadEarlier() }
        } label: {
          Text(
            "Load earlier messages", tableName: "Tutor")
        }
        .buttonStyle(.outline)
      }
      .frame(maxWidth: .infinity)
    }
  }
}

/// Reads the thread only for someone who can talk to the buddy: a guest's or a visitor's has
/// nothing to read.
private struct LoadsThread: ViewModifier {
  let thread: Resource<TutorThreadPage>
  let isActive: Bool

  func body(content: Content) -> some View {
    if isActive {
      content.loads(thread, refreshable: false)
    } else {
      content
    }
  }
}

private struct TutorDayLabel: View {
  let date: Date

  var body: some View {
    tutorDayLabel(date)
      .typeStyle(.label)
      .foregroundStyle(.mutedForeground)
      .frame(maxWidth: .infinity)
      .accessibilityAddTraits(.isHeader)
  }
}
