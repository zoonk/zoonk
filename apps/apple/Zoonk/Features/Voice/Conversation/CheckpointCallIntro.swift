import SwiftUI

/// A checkpoint's call before it's made, read without writing anything. Call makes the call.
struct CheckpointCallIntro: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router
  @State private var isStarting = false
  @State private var isWriting = false
  @State private var didFail = false
  @State private var needsPlus = false
  @State private var starting: Task<Void, Never>?

  let call: Resource<LanguageCheckpointCall>
  let blockId: String
  /// `callsNow`: the learner tapped Call on the intro, rather than having the call written first.
  let onStarted: (_ conversationId: String, _ callsNow: Bool) -> Void

  var body: some View {
    content
      .loads(call)
      .studySkipOptions(isStarting && !isWriting ? nil : .task(.block(blockId)))
      .navigationTitle(ConversationTitle.checkpoint(weekly: isWeekly))
      .onDisappear { starting?.cancel() }
      .onChange(of: call.value, initial: true) { _, value in
        if case .LanguageCheckpointCallEarlierFirst? = value {
          router.showRoot(of: .today)
        }
      }
  }

  private var isWeekly: Bool {
    switch call.value {
    case .LanguageCheckpointCallIntro(let preview)?: preview.intro.challenge == .weekly
    case .LanguageCheckpointCallPreparing(let preparing)?: preparing.challenge == .weekly
    default: false
    }
  }

  @ViewBuilder
  private var content: some View {
    switch call.state {
    case .loaded(.LanguageCheckpointCallIntro(let preview)):
      ConversationIntro(
        intro: CallIntro(preview.intro), isLocked: needsPlus,
        barNote: startFailure.map { BarNote($0) }
      ) {
        if needsPlus {
          CallStartFooter(isLocked: true, callee: nil) {}
        } else {
          startButton(writesFirst: false, callee: preview.intro.character.name)
        }
      }
    case .loaded(.LanguageCheckpointCallPreparing) where needsPlus,
      .loaded(.LanguageCheckpointCallPlusRequired):
      lockedCall
    case .loaded(.LanguageCheckpointCallPreparing(let preparing)):
      StateMessage {
        Label(preparing.unitTitle, systemImage: "phone")
      } description: {
        Text(
          "A short voice call with an AI character, about this unit.",
          tableName: "Voice", comment: "A language checkpoint's call that isn't written yet")
      } actions: {
        if isWriting {
          WritingWait(
            title: Text(
              "Getting your call ready", tableName: "Voice",
              comment: "A checkpoint's call is being written"),
            hint: Text(
              "This takes about half a minute.", tableName: "Voice",
              comment: "How long getting a checkpoint's call ready takes; it opens by itself"))
        } else {
          if let startFailure {
            FailureLine(message: startFailure)
              .typeStyle(.body)
          }

          startButton(writesFirst: true, callee: nil)
        }
      }
      .lonePage()
    case .empty, .failed(.notFound), .loaded(.LanguageCheckpointCallNotLanguage),
      .loaded(.LanguageCheckpointCallUnknown):
      NotFoundView()
    case .failed(let error) where error != .unauthorized:
      CallLoadFailed {
        Task { await call.refresh() }
      }
    default:
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }

  /// The screen form of the gate: what stopped, why the plan doesn't need it, and "Subscribe".
  private var lockedCall: some View {
    StateMessage {
      Label {
        CallStartFooter.lockedTitle
      } icon: {
        Image(systemName: "phone")
      }
    } description: {
      CallStartFooter.lockedLine
    }
    .bottomBar {
      CallStartFooter(isLocked: true, callee: nil) {}
    }
    .lonePage()
  }

  private func startButton(writesFirst: Bool, callee: String?) -> some View {
    BusyButton(isBusy: isStarting) {
      starting = Task { await start(writesFirst: writesFirst) }
    } label: {
      if writesFirst {
        Text(
          "Start", tableName: "Voice",
          comment: "[start-button] Gets a checkpoint's call ready, then opens it")
      } else {
        CallButtonTitle(callee: callee)
      }
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private var startFailure: LocalizedStringResource? {
    didFail
      ? LocalizedStringResource(
        "The call didn't start. Try again in a moment.", table: "Voice",
        comment: "Starting a checkpoint call failed")
      : nil
  }

  /// Mirrors main's `startCheckpointCallAction`: what changed since the intro was read (earlier
  /// work, the block finished elsewhere, the block gone, a call no longer written) shows as the
  /// intro is read again; only a failure is worth another try.
  private func start(writesFirst: Bool) async {
    isStarting = true
    didFail = false
    defer {
      isStarting = false
      isWriting = false
    }

    guard let started = await started(writesFirst: writesFirst) else {
      await call.refresh()
      return
    }

    switch started {
    case .done(.done(let conversationId)):
      onStarted(conversationId, !writesFirst)
    case .done(.refused(let refusal)) where refusal.isPlusRequired:
      needsPlus = true
    case .done(.refused(let refusal)) where Self.changes.contains(refusal.code):
      await call.refresh()
    case .failed(.notFound):
      await call.refresh()
    case .done(.refused), .failed:
      didFail = true
    case .obsolete:
      break
    }
  }

  /// Nil when the intro's call isn't written any more.
  private func started(writesFirst: Bool) async -> MutationResult<Refusable<String>>? {
    let input = Components.Schemas.LanguageConversationStartInput
      .LanguageConversationStartInputCheckpoint(
        .init(blockId: blockId, kind: .checkpoint))

    if writesFirst {
      return await voice.startConversation(input) { isWriting = true }
    }

    switch await voice.startWrittenConversation(input) {
    case .done(.done(let answer)): return .done(answer)
    case .done(.writing): return nil
    case .failed(let error): return .failed(error)
    case .obsolete: return .obsolete
    }
  }

  private static let changes: Set<String> = ["BLOCK_FINISHED", "EARLIER_FIRST"]
}
