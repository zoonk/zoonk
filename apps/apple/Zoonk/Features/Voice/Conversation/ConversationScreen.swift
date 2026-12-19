import SwiftUI

struct ConversationScreen: View {
  enum Source: Equatable {
    case conversation(String)
    case preview(CallSource)
  }

  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var phase
  @Environment(\.isCoveredByTask) private var covered
  @State private var isInCall = false
  @State private var day: DayResult?
  @State private var started: String?
  @State private var intent: CallIntent?
  @State private var checkpointCall: Resource<LanguageCheckpointCall>?
  @State private var page: Resource<CallPage>?
  @State private var prepared: CallSource?

  let source: Source
  var onSaved: (() -> Void)? = nil

  init(conversationId: String, onSaved: (() -> Void)? = nil) {
    source = .conversation(conversationId)
    self.onSaved = onSaved
  }

  init(preview: CallSource) {
    source = .preview(preview)
  }

  init(checkpointBlockId: String) {
    source = .preview(.checkpoint(blockId: checkpointBlockId))
  }

  var body: some View {
    NavigationStack {
      Group {
        if let started {
          conversation(started)
        } else if let page, let prepared {
          preview(page, source: prepared).loads(page)
        } else {
          switch source {
          case .conversation(let id):
            conversation(id)
          case .preview(.checkpoint(let blockId)):
            if let checkpointCall {
              checkpoint(checkpointCall, blockId: blockId)
                .loads(checkpointCall)
            }
          case .preview: ProgressView()
          }
        }
      }
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        if !isInCall {
          ToolbarItem(placement: .cancellationAction) {
            Button(role: .close) {
              intent = nil
              dismiss()
            }
          }
        }
      }
    }
    .interactiveDismissDisabled(isInCall)
    .onAppear {
      if case .preview(let source) = source, page == nil, checkpointCall == nil {
        refresh(source)
      }
    }
    .onChange(of: phase) { if phase == .background { intent = nil } }
    .onChange(of: covered) { if covered { intent = nil } }
    .onChange(of: voice.cache.session.authenticatedSession) { intent = nil }
    .onDisappear { intent = nil }
  }

  private func refresh(_ source: CallSource) {
    if case .checkpoint(let blockId) = source {
      checkpointCall = voice.checkpointCall(blockId: blockId)
    } else {
      prepared = source
      page = voice.callPage(source)
    }
  }

  private func start(_ id: String, _ intent: CallIntent) {
    guard phase == .active, !covered else { return }
    self.intent = intent
    started = id
  }

  @ViewBuilder private func preview(_ page: Resource<CallPage>, source: CallSource) -> some View {
    switch page.state {
    case .idle, .loading: ProgressView()
    case .empty, .failed(.notFound): NotFoundView()
    case .failed: CallLoadFailed { Task { await page.refresh() } }
    case .loaded(let value):
      if let id = value.conversationId, !value.call.paused, value.call.limit == nil,
        !value.plusRequired
      {
        ProgressView().onAppear { started = id }
      } else {
        CallPreview(
          source: source, title: value.title, topics: value.practiceTopics,
          intro: value.intro.map { CallIntro($0.value1) }, practice: value.call,
          previewId: value.previewId, plusRequired: value.plusRequired, refresh: refresh,
          start: start
        )
        .id(value.previewId)
      }
    }
  }

  @ViewBuilder private func checkpoint(_ call: Resource<LanguageCheckpointCall>, blockId: String)
    -> some View
  {
    let source = CallSource.checkpoint(blockId: blockId)
    switch call.state {
    case .idle, .loading: ProgressView()
    case .empty, .failed(.notFound), .loaded(.LanguageCheckpointCallNotLanguage),
      .loaded(.LanguageCheckpointCallUnknown):
      NotFoundView()
    case .failed: CallLoadFailed { Task { await call.refresh() } }
    case .loaded(.LanguageCheckpointCallReady(let made)):
      conversation(made.conversationId, checkpointBlockId: blockId)
    case .loaded(.LanguageCheckpointCallIntro(let preview)):
      CallPreview(
        source: source, title: preview.intro.title, topics: [], intro: CallIntro(preview.intro),
        refresh: refresh, start: start)
    case .loaded(.LanguageCheckpointCallPreparing(let preparing)):
      CallPreview(
        source: source, title: preparing.unitTitle, topics: preparing.topics ?? [],
        refresh: refresh, start: start)
    case .loaded(.LanguageCheckpointCallPlusRequired):
      StateMessage {
        CallLock.planned.title
      } description: {
        CallLock.planned.line
      }
      .bottomBar { SubscribeButton().buttonStyle(.mainAction) }
      .lonePage()
    }
  }

  private func conversation(
    _ conversationId: String, checkpointBlockId: String? = nil
  ) -> some View {
    ConversationLoad(
      conversationId: conversationId, intent: $intent, isInCall: $isInCall,
      checkpointBlockId: checkpointBlockId, day: $day, onSaved: onSaved,
      onRunningMock: openRunningMock
    ) { source in
      day = nil
      intent = nil
      started = nil
      refresh(source)
    }
    .id(conversationId)
  }

  /// Main's redirect: a finished task of a mock still running opens the mock, which it closes back
  /// to when the mock opened it.
  private func openRunningMock(_ mockId: String) {
    if let onSaved {
      onSaved()
      return
    }

    router.dismissTask()
    router.open(.mock(blockId: mockId))
  }
}

private struct ConversationLoad: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(LearnerSummaryStore.self) private var learner

  let conversationId: String
  @Binding var intent: CallIntent?
  @Binding var isInCall: Bool
  let checkpointBlockId: String?
  @Binding var day: DayResult?
  let onSaved: (() -> Void)?
  let onRunningMock: (String) -> Void
  let replay: (CallSource) -> Void

  var body: some View {
    let conversation = voice.conversation(id: conversationId)

    content(conversation)
      .loads(conversation, refreshable: false)
  }

  @ViewBuilder
  private func content(_ resource: Resource<LanguageConversation>) -> some View {
    switch resource.state {
    case .idle, .loading:
      PageLoading()
        .navigationTitle(untitledCall)
    case .empty, .failed(.notFound):
      NotFoundView()
        .navigationTitle(untitledCall)
    case .failed:
      CallLoadFailed {
        intent = nil
        Task { await resource.refresh() }
      }
      .navigationTitle(untitledCall)
    case .loaded(let value):
      if value.runningMockId != nil {
        RunningMockRedirect(resource: resource, onRunningMock: onRunningMock)
          .taskTitle(ConversationTitle(conversation: value).text)
      } else if value.result != nil {
        ConversationResultView(
          conversation: value, activeGoalID: learner.summary.value?.activeGoalID, day: day,
          replay: replay
        )
        .taskTitle(ConversationTitle(conversation: value).text)
      } else {
        LiveCallRun(
          conversation: value, isInCall: $isInCall, intent: $intent,
          checkpointBlockId: checkpointBlockId
        ) { saved in
          if let onSaved {
            // The mock's result reopens this call for its feedback.
            resource.invalidate()
            onSaved()
            return
          }

          day = saved
          await resource.refresh()
        }
        .taskTitle(
          isInCall && value.callsCharacter
            ? Text(value.title) : ConversationTitle(conversation: value).text)
      }
    }
  }

  private var untitledCall: Text {
    Text("Conversation", tableName: "Voice", comment: "Names a call's screen until the call loads")
  }
}

/// Sends the learner to the mock only from a read made on this visit, as main reads the call on
/// every visit: an earlier read may predate the mock's end and bounce them back from its report.
private struct RunningMockRedirect: View {
  let resource: Resource<LanguageConversation>
  let onRunningMock: (String) -> Void

  var body: some View {
    Group {
      if case .failed = resource.freshState {
        CallLoadFailed {
          Task { await reread() }
        }
      } else {
        PageLoading()
      }
    }
    .task { await reread() }
  }

  private func reread() async {
    resource.invalidate(rereadsWhileShown: false)
    await resource.load()

    if let mockId = resource.freshValue?.runningMockId {
      onRunningMock(mockId)
    }
  }
}

struct CallLoadFailed: View {
  let retry: () -> Void

  var body: some View {
    PageLoadFailure {
      Label {
        Text("The call didn’t load", tableName: "Voice", comment: "Loading a conversation failed")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } retry: {
      retry()
    }
  }
}

enum LiveCallSaveState: Equatable {
  case saving
  case closing
  case failed
  case ended
  case takenOver
}

struct ConversationTitle {
  let conversation: LanguageConversation

  var text: Text {
    if let exam = conversation.mockExam, exam != .unrecognized {
      return switch exam {
      case .unrecognized: Text(verbatim: "")
      case .ielts:
        Text("IELTS speaking mock", tableName: "Voice")
      case .toefl:
        Text("TOEFL speaking mock", tableName: "Voice")
      }
    }

    if let examTask = conversation.speakingTask {
      return Text(examTask.title)
    }

    if conversation.weeklyActivity == .conversation || conversation.challenge == .weekly {
      return Self.checkpoint(weekly: true)
    }

    if conversation.kind == .checkpoint {
      return Self.checkpoint(weekly: false)
    }

    return Text("Practice call", tableName: "Voice", comment: "A practice call's title")
  }

  static func checkpoint(weekly: Bool) -> Text {
    weekly
      ? Text("Conversation", tableName: "Voice", comment: "A practice call's title")
      : Text("Unit challenge", tableName: "Voice")
  }
}

private struct LiveCallRun: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var scenePhase
  @State private var call: LiveCall?
  @State private var saving: LiveCallSaveState?
  @State private var restarting: Task<Void, Never>?
  let conversation: LanguageConversation
  @Binding var isInCall: Bool
  @Binding var intent: CallIntent?
  @Environment(\.isCoveredByTask) private var covered
  @State private var connecting: Task<Void, Never>?
  let checkpointBlockId: String?
  let onSaved: (DayResult?) async -> Void

  var body: some View {
    Group {
      if let call {
        runView(call)
      } else {
        // Something to appear, so the call is made.
        Color.clear
      }
    }
    .studySkipOptions(skipSource)
    .onAppear { makeCall() }
    .onDisappear {
      connecting?.cancel()
      restarting?.cancel()
      UIApplication.shared.isIdleTimerDisabled = false
      call?.leave()
      isInCall = false
    }
    .onChange(of: call?.phase == .live) { _, live in
      UIApplication.shared.isIdleTimerDisabled = live
    }
    .onChange(of: call?.phase) { _, phase in
      isInCall = phase == .connecting || phase == .live || call?.dropped != nil
      if phase == .ended, saving == nil {
        save()
      }
    }
    .onChange(of: scenePhase) { _, phase in
      if phase == .background {
        if let call, call.phase == .live || call.phase == .connecting {
          end(call)
        } else {
          dropPendingStart()
        }
      }
      if phase == .active, let call {
        Task { await call.recheckMicrophone() }
      }
    }
    .onChange(of: covered) { if covered { dropPendingStart() } }
  }

  private func dropPendingStart() {
    connecting?.cancel()
    restarting?.cancel()
    if let call, call.phase == .idle || call.phase == .connecting {
      call.leave()
    }
  }

  private func connect(_ call: LiveCall, typing: Bool = false, takeover: Bool = false) {
    connecting?.cancel()
    connecting = Task {
      guard !Task.isCancelled, scenePhase == .active, !covered else { return }
      if typing { await call.startTyping() } else { await call.start(takeover: takeover) }
    }
  }

  private var skipSource: StudySkipSource? {
    guard let call, call.phase == .idle, !call.continuing, intent == nil,
      call.dropped == nil, saving == nil
    else { return nil }

    return checkpointBlockId.map { .task(blockID: $0) }
  }

  private func makeCall(soFar: CallSoFar? = nil) {
    guard call == nil else {
      return
    }

    let created = LiveCall(
      conversation: conversation,
      client: .live(conversationId: conversation.id, voice: voice, api: voice.liveCalls),
      soFar: soFar)
    call = created

    if let intent {
      self.intent = nil
      if intent.matches(conversation) { connect(created, typing: intent.typing) }
    }
  }

  /// The call so far goes on, as calling someone back does; the server says when it's a new call. A
  /// dropped call's reconnect may still be reserving: the next run must name its connection.
  private func restart(takeover: Bool = false, callNow: Bool = true) {
    guard let previous = call else {
      return
    }

    func replace() {
      let soFar = previous.soFar
      previous.leave()
      saving = nil
      call = nil
      makeCall(soFar: soFar)

      if callNow, let call { connect(call, takeover: takeover) }
    }

    guard previous.continuing else {
      replace()
      return
    }

    restarting?.cancel()
    restarting = Task {
      await previous.settled()

      // Ended while it waited: the save has the call.
      if !Task.isCancelled, saving == nil {
        replace()
      }
    }
  }

  /// Once the call is being saved, the transcript stays with the save's status.
  @ViewBuilder
  private func runView(_ call: LiveCall) -> some View {
    if saving == .ended || saving == .takenOver {
      CallProblemView(problem: .saveEnded(takenOver: saving == .takenOver)) { action in
        handle(action, call: call)
      }
    } else if saving != nil {
      liveView(call)
    } else if let dropped = call.dropped {
      DroppedCallView(
        dropped: dropped, limit: call.limit, name: conversation.character.name,
        lock: CallLock(conversation)
      ) {
        action in
        handle(action, call: call)
      }
    } else if conversation.locked || call.failure == .plusRequired {
      ConversationIntro(intro: CallIntro(conversation), lock: CallLock(conversation)) {
        SubscribeButton().buttonStyle(.mainAction)
      }
    } else if call.phase == .idle, !call.continuing {
      ConversationIntro(
        intro: CallIntro(conversation),
        microphoneOff: call.micBlocked ? conversation.character.name : nil
      ) {
        if call.micBlocked {
          CallMicrophoneOff {
            connect(call, typing: true)
          }
        } else {
          Button {
            connect(call)
          } label: {
            CallButtonTitle(callee: callee)
          }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
        }
      }
    } else if call.phase == .failed, let failure = call.failure {
      CallProblemView(problem: .call(failure, call.limit)) { action in
        handle(action, call: call)
      }
    } else {
      liveView(call)
    }
  }

  private func liveView(_ call: LiveCall) -> some View {
    ConversationLiveView(
      call: call, conversation: conversation, saving: saving,
      onEnd: { end(call) },
      onRetrySave: save)
  }

  private func end(_ call: LiveCall) {
    restarting?.cancel()
    if call.endFromControl() {
      restart(callNow: false)
    } else if saving == nil {
      save()
    }
  }

  private var callee: String? {
    conversation.callsCharacter ? conversation.character.name : nil
  }

  private func handle(_ action: CallProblemAction, call: LiveCall) {
    switch action {
    case .retry:
      restart()
    case .takeover:
      restart(takeover: true)
    case .type:
      connect(call, typing: true)
    case .end:
      save()
    case .back:
      dismiss()
    }
  }

  /// Nothing is saved, reviewed or rewarded until the server confirmed the call closed.
  private func save() {
    guard let call else { return }

    saving = .saving
    var task = UIBackgroundTaskIdentifier.invalid
    func endTask() {
      guard task != .invalid else { return }
      UIApplication.shared.endBackgroundTask(task)
      task = .invalid
    }
    task = UIApplication.shared.beginBackgroundTask(
      withName: "End call", expirationHandler: endTask)
    Task {
      defer { endTask() }
      await complete(call)
    }
  }

  private func complete(_ call: LiveCall) async {
    guard let completionInput = await call.finish() else {
      saving = .closing
      return
    }

    let api = voice.liveCalls
    let conversationId = conversation.id
    let completion = await voice.cache.mutate { identity in
      try await api.complete(
        conversationId: conversationId, input: completionInput, token: identity.bearerToken)
    }

    switch completion {
    case .done(.completed(let completed)):
      voice.cache.invalidate([.userProgress, .goals, .learnerModel, .allowance])
      await onSaved(DayResult(completed))
    case .done(.ended):
      saving = .ended
    case .done(.takenOver):
      saving = .takenOver
    case .done(.failed), .failed:
      saving = .failed
    case .obsolete:
      break
    }
  }
}
