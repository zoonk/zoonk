import SwiftUI

struct TutorComposerBar: View {
  @Bindable var conversation: TutorConversation
  let canTalk: Bool
  let buddyName: String
  let suggestions: [TutorSuggestion]
  let placeholder: Text
  /// Each raise puts the cursor here.
  var focusRequest = 0
  /// Off when the conversation shows the suggestions under its greeting instead.
  var showsSuggestions = true

  @FocusState private var isFocused: Bool

  var body: some View {
    // Draws again when a limit lifts, which enables Send.
    OpeningClock(availableAt: conversation.limit?.liftsAt) { _ in
      content
    }
  }

  private var content: some View {
    VStack(alignment: .leading, spacing: 10) {
      if !canTalk {
        signUpPrompt
      } else {
        if showsSuggestions {
          TutorSuggestionChips(conversation: conversation, suggestions: suggestions)
        }

        VStack(alignment: .leading, spacing: 0) {
          if let limit = conversation.limit {
            TutorLimitNotice(failure: limit)
              .padding(.bottom, 16)
          }

          composer

          if conversation.limit == nil, let failure = conversation.askFailure, !failure.isLimit {
            FailureLine(
              message: failure == .failed
                ? String(
                  localized: "We couldn't send your last question. Try again.", table: "Tutor",
                  comment: "Sending a question to the buddy failed")
                : failure.message
            )
            .typeStyle(.note)
            .padding(.top, 8)
          }
        }
      }
    }
    .listRowEdges()
    .padding(.vertical, 8)
    // The notice leaves as a short break ends, so the bar, which stays, says that sending is back.
    .announcesStatus(
      conversation.isShortBreakOver ? String(localized: HelpLimit.tryAgainNow) : nil)
  }

  private var composer: some View {
    HStack(alignment: .bottom, spacing: 8) {
      MultilineTextField(
        text: $conversation.draft, limit: 2000, prompt: placeholder,
        label: Text(
          "Message \(buddyName)", tableName: "Tutor",
          comment: "The buddy's composer for VoiceOver; the argument is the buddy's name")
      )
      .lineLimit(1...6)
      .focused($isFocused)
      .onChange(of: focusRequest) { isFocused = true }
      .onKeyPress(.return, phases: .down) { press in
        guard TutorComposerKeys.returnSends(modifiers: press.modifiers) else {
          return .ignored
        }

        send()
        return .handled
      }
      .typeStyle(.reading)
      .padding(.vertical, 4)
      .frame(minHeight: 30)

      Button(action: send) {
        Label {
          Text("Send", tableName: "Tutor", comment: "Sends the question to the buddy")
        } icon: {
          Image(systemName: "arrow.up")
            .fontWeight(.semibold)
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.mainAction.icon)
      .controlSize(.small)
      .keyboardShortcut(.return, modifiers: .command)
      .disabled(!conversation.canSendDraft)
    }
    // Main's `min-h-11`: 44pt on one line, the send button 8pt in from the end.
    .padding(.leading, 14)
    .padding(.trailing, 8)
    .padding(.vertical, 7)
    .inputPanel(isFocused: isFocused, softFocus: true)
  }

  private var signUpPrompt: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text(
        "Create a free account to start the conversation.", tableName: "Tutor",
        comment: "Guests and visitors can't talk to the buddy"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      TutorRemedyButton(failure: .signUpRequired, retry: {})
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func send() {
    guard conversation.canSendDraft else {
      return
    }

    Task { await conversation.send() }
  }
}

struct TutorSuggestionChips: View {
  let conversation: TutorConversation
  let suggestions: [TutorSuggestion]

  var body: some View {
    if conversation.thread.value?.turns.isEmpty == true, !conversation.hasUnsentQuestion,
      !suggestions.isEmpty
    {
      TapChips {
        ForEach(suggestions) { suggestion in
          Button {
            Task { await conversation.send(suggestion) }
          } label: {
            Text(suggestion.label)
              .multilineTextAlignment(.leading)
          }
          .disabled(!conversation.canAsk)
        }
      }
      .accessibilityElement(children: .contain)
      .accessibilityLabel(
        Text("Suggestions", tableName: "Tutor", comment: "Questions to the buddy sent with one tap")
      )
    }
  }
}

enum TutorComposerKeys {
  /// Return sends, as on main; Shift-Return starts a new line.
  static func returnSends(modifiers: EventModifiers) -> Bool {
    !modifiers.contains(.shift)
  }
}

struct TutorLimitNotice: View {
  let failure: TutorFailure

  var body: some View {
    LimitClock(limit: failure.helpLimit) { now in
      notice(failure.words(now: now))
    }
    // Said once as it shows, not again each time a short break's wait counts down.
    .onChange(of: failure, initial: true) {
      AccessibilityNotification.Announcement(failure.words().said).post()
    }
  }

  private func notice(_ words: LimitWords) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      GateWords(title: words.title.map(Text.init), line: words.line.map(Text.init))

      TutorRemedyButton(failure: failure, retry: {})
        .controlSize(.small)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct TutorRemedyButton: View {
  @Environment(\.tutorPlaces) private var places

  let failure: TutorFailure
  let retry: () -> Void

  var body: some View {
    switch failure.remedy {
    case .createAccount:
      Button {
        places.open(.account)
      } label: {
        Text("Create a free account", tableName: "Tutor", comment: "Opens sign-up from the buddy")
      }
      .buttonStyle(.outline)
    case .subscribe:
      SubscribeButton()
        .buttonStyle(.outline)
    case .signIn:
      Button {
        places.open(.account)
      } label: {
        Text("Log in", tableName: "Tutor", comment: "Opens sign-in after the session expired")
      }
      .buttonStyle(.outline)
    case .tryAgain:
      Button(action: retry) {
        Label {
          Text("Try again", tableName: "Tutor", comment: "Asks the buddy again after a failure")
        } icon: {
          Image(systemName: "arrow.clockwise")
        }
      }
      .buttonStyle(.outline)
    case .none:
      EmptyView()
    }
  }
}
