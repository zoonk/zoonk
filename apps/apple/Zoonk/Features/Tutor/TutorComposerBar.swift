import SwiftUI

struct TutorComposerBar: View {
  @Bindable var conversation: TutorConversation
  let buddyName: String
  let scopeHint: Text
  let canSend: Bool
  let availableHeight: CGFloat
  let placeholder: Text
  /// Each raise puts the cursor here.
  var focusRequest = 0

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @State private var isFocused = false

  var body: some View {
    let line = TypeStyle.reading.rowHeight(dynamicTypeSize).rounded(.up)
    let fieldInset: CGFloat = 4
    let panelInset: CGFloat = 7
    let room = availableHeight / 4 - 2 * (fieldInset + panelInset)
    let limit = 2000
    let showsCount = CharactersLeft.shown(in: conversation.draft, limit: limit) != nil
    let retries = conversation.hasUnsentQuestion && !conversation.isAsking
    let lines = max(showsCount ? 2 : 1, min(6, Int(room / line)))
    let prompt =
      lines == 1 && dynamicTypeSize.isAccessibilitySize
      ? Text("Question", tableName: "Feedback") : placeholder

    HStack(alignment: .bottom, spacing: 8) {
      MaterialWords(
        text: $conversation.draft, isFocused: $isFocused, limit: limit, prompt: prompt,
        label: Text("Message \(buddyName)", tableName: "Tutor"),
        style: .reading, maxLines: lines, returnKey: .default
      )
      .accessibilityHint(scopeHint, isEnabled: !showsCount)
      .onChange(of: focusRequest) { isFocused = true }
      .onKeyPress(.return, phases: .down) { press in
        guard TutorComposerKeys.returnSends(modifiers: press.modifiers) else {
          return .ignored
        }

        send()
        return .handled
      }
      .padding(.vertical, fieldInset)
      .frame(minHeight: 30)

      Button(action: send) {
        Label {
          if retries {
            Text(
              "Retry last question", tableName: "Tutor",
              comment: "Retries a question the buddy may already have received.")
          } else {
            Text("Send", tableName: "Tutor")
          }
        } icon: {
          Image(systemName: retries ? "arrow.counterclockwise" : "arrow.up")
            .fontWeight(.semibold)
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.mainAction.icon)
      .controlSize(.small)
      .keyboardShortcut(.return, modifiers: .command)
      .disabled(!canSend)
      .frame(minHeight: line + 2 * fieldInset)
      .padding(.bottom, showsCount ? TypeStyle.data.rowHeight(dynamicTypeSize) : 0)
    }
    // Main's `min-h-11`: 44pt on one line, the send button 8pt in from the end.
    .padding(.leading, 12)
    .padding(.trailing, 8)
    .padding(.vertical, panelInset)
    .inputPanel(isFocused: isFocused, softFocus: true)
    .listRowEdges()
    .padding(.vertical, 8)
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

  /// The learner's own kind of question takes the comparison's place, sent as their own words.
  private var offered: [TutorSuggestion] {
    guard let learned = conversation.learned?.value ?? nil, !learned.isEmpty else {
      return suggestions
    }

    return suggestions.map { suggestion in
      suggestion.lessonSuggestionID == "comparison"
        ? TutorSuggestion(id: "learned", label: learned) : suggestion
    }
  }

  var body: some View {
    if conversation.thread.value != nil, conversation.turns.isEmpty,
      !conversation.hasUnsentQuestion,
      !suggestions.isEmpty
    {
      TapChips {
        ForEach(offered) { suggestion in
          Button {
            Task { await conversation.send(suggestion) }
          } label: {
            Text(suggestion.label)
              .multilineTextAlignment(.leading)
          }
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
        Text("Create a free account", tableName: "Tutor")
      }
      .buttonStyle(.outline)
    case .subscribe:
      SubscribeButton()
        .buttonStyle(.outline)
    case .signIn:
      Button {
        places.open(.account)
      } label: {
        Text("Log in", tableName: "Tutor")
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
