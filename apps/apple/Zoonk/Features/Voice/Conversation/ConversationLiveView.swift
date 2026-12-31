import SwiftUI

/// Nothing is graded while talking. Once the call ends its transcript stays, and the controls give
/// way to the save's status, so the end reads as an ending, never as a drop.
struct ConversationLiveView: View {
  @Environment(\.isToolbarVertical) private var isToolbarVertical
  @State private var isShowingPhrases = false
  @State private var isShowingGoals = false
  @State private var phrasesBeside = false
  /// Above the panes: folding or resizing recreates them, and the draft stays.
  @State private var reply = ""
  /// Once: a resize recreating the field mustn't bring the keyboard back.
  @State private var focusesReply = true

  let call: LiveCall
  let conversation: LanguageConversation
  /// Set once the call ended.
  let saving: LiveCallSaveState?
  let onEnd: () -> Void
  let onRetrySave: () -> Void

  var body: some View {
    Group {
      if let parts = conversation.objectives {
        test(parts: parts)
      } else {
        callColumn(besideAside: false)
          .pageColumnFrame()
          .lonePage()
      }
    }
    .presentsSheet(isPresented: $isShowingPhrases) {
      NavigationStack {
        ScrollView {
          CallPhrases(conversation: conversation)
            .frame(maxWidth: .infinity, alignment: .leading)
            .scenePadding()
        }
        .sheetClose { isShowingPhrases = false }
      }
      .presentationDetents([.medium, .large])
      .zoonkSheet()
    }
    .modifier(CallAnnouncements(call: call, name: conversation.character.name))
  }

  private func test(parts: LanguageConversation.ObjectivesPayload) -> some View {
    // Side panels are panes, never inspectors: one presented while iPhone Duo is folded misplaces
    // the call beside it.
    PaneSplit(primaryShare: 0.55) {
      callColumn(besideAside: true)
    } secondary: {
      ScrollView {
        VStack(alignment: .leading, spacing: 20) {
          testContent(parts)

          if phrasesBeside {
            CallPhrases(conversation: conversation)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .scenePadding()
      }
      .background(Color(.systemBackground))
    } single: {
      callColumn(besideAside: false)
        .safeAreaBar(edge: .top) {
          Button {
            isShowingGoals = true
          } label: {
            ListRow(
              conversation.speakingTask == nil
                ? Text("Call goals", tableName: "Voice", comment: "Goals for the conversation")
                : Text(
                  "Your task", tableName: "Voice", comment: "The speaking task to do on this call")
            ) {
              RowSymbol("target")
            } trailing: {
              if conversation.speakingTask == nil {
                Text(verbatim: "\(call.metLabels.count)/\(parts.count)")
                  .accessibilityLabel(
                    Text(
                      "\(call.metLabels.count) of \(parts.count)",
                      tableName: "Voice",
                      comment: "Goals met out of all"))
              }
            }
            .disclosureChevron()
          }
          .buttonStyle(.plain)
          .scenePadding(.horizontal)
          .frame(minHeight: 44)
        }
    }
    .safeAreaBar(edge: .top) {
      // A vertical bar (iPhone Duo) has no room for the clock, so it tops the call, on its page.
      if isToolbarVertical {
        CallHeader(call: call)
          .scenePadding(.horizontal)
          .frame(maxWidth: .infinity)
          .keepsBeforeHinge()
      }
    }
    .toolbar {
      if !isToolbarVertical {
        ToolbarItem(placement: .principal) {
          CallHeader(call: call)
        }
      }
    }
    .presentsSheet(isPresented: $isShowingGoals) {
      NavigationStack {
        ScrollView {
          testContent(parts)
            .frame(maxWidth: .infinity, alignment: .leading)
            .scenePadding()
        }
        .sheetClose { isShowingGoals = false }
      }
      .presentationDetents([.medium, .large])
      .zoonkSheet()
    }
  }

  @ViewBuilder
  private func testContent(_ parts: LanguageConversation.ObjectivesPayload) -> some View {
    if let task = conversation.speakingTask {
      ExamTaskCard(card: task.card)
        .typesettingLanguage(.init(identifier: task.language))
    } else {
      CallGoals(parts: parts, language: conversation.targetLanguage, met: call.metLabels)
    }
  }

  private func callColumn(besideAside: Bool) -> some View {
    CallTranscript(call: call, conversation: conversation)
      // The controls belong to the call's column, so they stay beside the aside rather than under
      // it, and one column moves them off iPhone Duo's fold.
      .bottomSafeAreaBar(holdsField: true) {
        VStack(spacing: 12) {
          if call.phase == .ended || saving != nil {
            CallEndedStatus(
              state: saving ?? .saving,
              isGrading: conversation.kind == .speakingMock || conversation.speakingTask != nil,
              onRetry: onRetrySave)
          } else {
            CallTurnRow(call: call, conversation: conversation)
            CallReply(call: call, reply: $reply, focusesReply: $focusesReply)
            controls(besideAside: besideAside)
          }
        }
        .scenePadding(.horizontal)
        .padding(.top, pageMargin)
        .barFootRoom()
        .keepsOffFold()
      }
  }

  private func controls(besideAside: Bool) -> some View {
    CallControls(call: call, onEnd: onEnd) {
      // Beside the call the aside shows the phrases; in one column a sheet does, so they don't
      // grow the transcript the call is following.
      if besideAside {
        phrasesBeside = true
      } else {
        isShowingPhrases = true
      }
    }
  }
}

/// Follows the newest line until the learner scrolls back to read, and offers the way back.
private struct CallTranscript: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var position = ScrollPosition()
  @State private var isFollowing = true

  let call: LiveCall
  let conversation: LanguageConversation

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        CharacterRow(intro: CallIntro(conversation), isTalking: call.signals.isCharacterTalking)

        lines
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .scenePadding()
    }
    .scrollPosition($position)
    .scrollDismissesKeyboard(.interactively)
    .onChange(of: call.turns) {
      if isFollowing {
        scrollToEnd()
      }
    }
    // The keyboard or a taller bar covers the end: the newest line stays in sight.
    .onScrollGeometryChange(for: CGFloat.self) { geometry in
      geometry.containerSize.height - geometry.contentInsets.top - geometry.contentInsets.bottom
    } action: { old, new in
      if isFollowing, new < old {
        position.scrollTo(edge: .bottom)
      }
    }
    // Only the learner's own scrolling decides: following's animation passes through the middle.
    .onScrollPhaseChange { _, phase, context in
      switch phase {
      case .tracking, .interacting:
        isFollowing = false
      case .idle where !isFollowing:
        let geometry = context.geometry
        isFollowing =
          geometry.contentOffset.y + geometry.containerSize.height - geometry.contentInsets.bottom
          >= geometry.contentSize.height - 24
      default:
        break
      }
    }
    .overlay(alignment: .bottom) {
      if !isFollowing {
        Button {
          isFollowing = true
          scrollToEnd()
        } label: {
          Label {
            Text(
              "Scroll to latest", tableName: "Voice")
          } icon: {
            Image(systemName: "arrow.down")
          }
          .labelStyle(.iconOnly)
        }
        .buttonStyle(.glass)
        .buttonBorderShape(.circle)
        .controlSize(.large)
        .padding(.bottom, 8)
      }
    }
  }

  private var lines: some View {
    VStack(alignment: .leading, spacing: 12) {
      ForEach(Array(call.turns.enumerated()), id: \.offset) { _, turn in
        if turn.speaker == .learner {
          let said = conversation.inReadingScript(turn.text)
          LearnerBubble(
            words: said,
            spokenLabel: Text(
              "You: \(said)", tableName: "Voice", comment: "VoiceOver: the learner's words"))
        } else {
          Text(turn.text)
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityLabel(Text(verbatim: "\(conversation.character.name): \(turn.text)"))
        }
      }
    }
    .typesettingLanguage(.init(identifier: conversation.targetLanguage))
  }

  private func scrollToEnd() {
    withAnimation(reduceMotion ? nil : .easeOut(duration: 0.3)) {
      position.scrollTo(edge: .bottom)
    }
  }
}

/// What's sent while the call connects goes out once it does. The field never takes focus by
/// itself: speaking is the main way to answer, and the keyboard would cover the conversation.
private struct CallReply: View {
  @FocusState private var isFocused: Bool

  let call: LiveCall
  @Binding var reply: String
  @Binding var focusesReply: Bool

  private var replyPlaceholder: String {
    String(
      localized: "Or type your reply", table: "Voice")
  }

  var body: some View {
    HStack(spacing: 8) {
      LabeledTextField(text: $reply, prompt: Text(replyPlaceholder)) {
        Text(replyPlaceholder)
      }
      .textFieldStyle(.plain)
      // The learner's keyboard may speak another language, whose corrections rewrite right words.
      .autocorrectionDisabled()
      .fieldBorder(isFocused: isFocused)
      .focused($isFocused)
      // The learner chose to type: the field takes the place of "Type instead", focus included.
      .onAppear {
        if focusesReply, call.micBlocked {
          isFocused = true
        }

        focusesReply = false
      }
      .submitLabel(.send)
      .onSubmit(send)
      .onChange(of: reply) { _, text in
        // Clearing the field after sending isn't typing.
        if !text.isEmpty {
          call.typing()
        }
      }
      .accessibilityLabel(Text("Type your reply", tableName: "Voice"))

      Button(action: send) {
        Label {
          Text("Send", tableName: "Voice")
        } icon: {
          Image(systemName: "paperplane")
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.mainAction.icon)
      .controlSize(.large)
      .disabled(reply.trimmingCharacters(in: .whitespaces).isEmpty)
    }
  }

  private func send() {
    call.sendText(reply)
    reply = ""
  }
}

private struct CallControls: View {
  let call: LiveCall
  let onEnd: () -> Void
  let onHelp: () -> Void

  var body: some View {
    HStack(alignment: .top, spacing: 8) {
      control(
        Text("Help", tableName: "Voice", comment: "[call-hints] Shows phrases to use in the call"),
        icon: "lifepreserver", action: onHelp)

      control(
        Text("Mute", tableName: "Voice"),
        icon: call.muted || call.micBlocked ? "mic.slash.fill" : "mic.fill",
        isEnabled: call.phase == .live && !call.micBlocked,
        isSelected: call.muted, action: call.toggleMute)

      control(
        call.phase == .connecting && !call.continuing
          ? Text("Cancel", tableName: "Voice", comment: "Stop ringing")
          : Text("End", tableName: "Voice", comment: "Ends the current call"),
        icon: "phone.down.fill", role: .destructive, action: onEnd)
    }
  }

  private func control(
    _ title: Text, icon: String, role: ButtonRole? = nil, isEnabled: Bool = true,
    isSelected: Bool = false, action: @escaping () -> Void
  ) -> some View {
    VStack(spacing: 4) {
      Button(role: role, action: action) {
        Label {
          title
        } icon: {
          Image(systemName: icon)
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(isSelected ? .mainAction.round : .outline.round)
      .controlSize(.extraLarge)
      .disabled(!isEnabled)
      .accessibilityAddTraits(isSelected ? .isSelected : [])
      .accessibilityShowsLargeContentViewer()

      title
        .typeStyle(.meta)
        .foregroundStyle(isEnabled ? AnyShapeStyle(.foreground) : AnyShapeStyle(.mutedForeground))
        .multilineTextAlignment(.center)
        .accessibilityHidden(true)
    }
    .frame(maxWidth: .infinity)
  }
}

struct CallHeader: View {
  let call: LiveCall

  var body: some View {
    if call.phase == .live {
      TimelineView(.periodic(from: .now, by: 1)) { context in
        let elapsed = call.elapsed(at: context.date)
        let talk = TimeInterval(max(call.callSeconds, 1))
        let remaining = max(talk - elapsed, 0)
        let time = Text(
          "\(PlanDate.clock(seconds: Int(remaining.rounded(.up)))) left", tableName: "Voice",
          comment: "Remaining call time")

        VStack(spacing: 4) {
          HStack(spacing: 6) {
            Circle()
              .fill(call.phase == .live ? AnyShapeStyle(.success) : AnyShapeStyle(.faint))
              .frame(width: 8, height: 8)

            time
              .typeStyle(.body).monospacedDigit()
          }

          Meter(value: remaining, total: talk)
            .frame(width: 96)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
          Text("Call time", tableName: "Voice", comment: "[call-timer] VoiceOver: the call's clock")
        )
        .accessibilityValue(time)
      }
    }
  }
}

/// The call is over: the transcript stays, and this says what happens with it.
private struct CallEndedStatus: View {
  @State private var isSlow = false

  let state: LiveCallSaveState
  let isGrading: Bool
  let onRetry: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Label {
        VStack(alignment: .leading, spacing: 2) {
          Text(verbatim: title)
            .typeStyle(.body.weight(.semibold))

          if let detail {
            Text(verbatim: detail)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
      } icon: {
        if state == .saving {
          ProgressView()
        } else {
          Image(systemName: "exclamationmark.triangle")
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
      // VoiceOver hears what the screen says the call is doing, an exam's grading included.
      .onAppear {
        if state == .saving {
          announcePolitely([title, detail].compactMap(\.self).joinedSentences())
        }
      }
      .announcesAlert(state == .failed ? title : nil)

      if state == .failed {
        Button(action: onRetry) {
          Text("Try again", tableName: "Voice", comment: "Retries saving a call")
            .frame(maxWidth: .infinity)
        }
        // main-action-in-page -- Drawn where the call's controls were, at the bottom.
        .buttonStyle(.mainAction)
        .controlSize(.large)
      }
    }
    .announcesStatus(isSlow ? detail : nil)
    .task(id: state) {
      isSlow = false

      guard state == .saving else {
        return
      }

      // Past this a save says it's still working: a call's feedback takes a few seconds, an
      // exam's grade about half a minute. A save that failed meanwhile cancels the wait.
      try? await Task.sleep(for: .seconds(isGrading ? 45 : 20))

      if !Task.isCancelled {
        isSlow = true
      }
    }
  }

  private var title: String {
    switch state {
    case .failed:
      String(
        localized: "We couldn’t save the call.", table: "Voice")
    default:
      String(
        localized: "Call ended", table: "Voice")
    }
  }

  private var detail: String? {
    guard state == .saving else {
      return nil
    }

    if isGrading {
      return isSlow
        ? String(
          localized: "Still rating your speaking. This is taking longer than usual.",
          table: "Voice")
        : String(
          localized:
            "Rating your speaking on the exam’s criteria. It usually takes about half a minute.",
          table: "Voice")
    }

    return isSlow
      ? String(
        localized: "Still writing your feedback. This is taking longer than usual.",
        table: "Voice")
      : String(
        localized: "Writing your feedback…", table: "Voice")
  }
}

private struct CallPhrases: View {
  let conversation: LanguageConversation

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Group {
        if conversation.hints.count == 1 {
          Text("A phrase you can use", tableName: "Voice", comment: "Help's phrase during a call")
        } else {
          Text("Phrases you can use", tableName: "Voice", comment: "Help's phrases during a call")
        }
      }
      .typeStyle(.body.weight(.semibold))

      ForEach(Array(conversation.hints.enumerated()), id: \.offset) { index, hint in
        HStack {
          VStack(alignment: .leading, spacing: 2) {
            Text(hint)
              .typesettingLanguage(.init(identifier: conversation.targetLanguage))
            if let meanings = conversation.hintMeanings, meanings.indices.contains(index),
              !meanings[index].isEmpty
            {
              Text(meanings[index]).typeStyle(.note).foregroundStyle(.mutedForeground)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
          SpeakButton(sound: .text(hint, language: conversation.targetLanguage, personal: true))
        }
        RowDivider()
      }
    }
  }
}

private struct CallGoals: View {
  let parts: LanguageConversation.ObjectivesPayload
  let language: String
  let met: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        Text("Call goals", tableName: "Voice", comment: "Goals for the conversation")
          .typeStyle(.body.weight(.semibold))
        Spacer()
        Text("\(met.count)/\(parts.count)")
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityAddTraits(.isHeader)
      .accessibilityLabel(
        Text("Call goals", tableName: "Voice", comment: "Goals for the conversation")
      )
      .accessibilityValue(
        Text(
          "\(met.count) of \(parts.count)", tableName: "Voice",
          comment: "Goals met out of all"))

      ForEach(parts, id: \.label) { objective in
        let isMet = met.contains(objective.label)

        Label {
          Text(objective.label)
            .typesettingLanguage(.init(identifier: language))
        } icon: {
          Image(systemName: isMet ? "checkmark.circle.fill" : "circle")
            .foregroundStyle(isMet ? AnyShapeStyle(.success) : AnyShapeStyle(.faint))
        }
        .accessibilityValue(
          isMet
            ? Text(
              LocalizedStringResource(
                "conversationGoalMet", defaultValue: "Done", table: "Voice",
                comment: "[goal-status] VoiceOver: a goal is met")) : Text(""))
      }
    }
  }
}

extension LanguageConversation {
  /// The words a call hears come in the script its transcriber writes: Cyrillic for Serbian, which
  /// most learners read in Latin letters.
  fileprivate func inReadingScript(_ text: String) -> String {
    guard readingScript?.value1 == .latn, targetLanguage.hasPrefix("sr") else { return text }
    return text.applyingTransform(StringTransform("Serbian-Latin/BGN"), reverse: false) ?? text
  }
}
