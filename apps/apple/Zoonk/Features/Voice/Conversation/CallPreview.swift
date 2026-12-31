import SwiftUI

struct CallPreview: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(\.scenePhase) private var phase
  @State private var visit = CallVisit()
  @State private var minutes: Int?
  @State private var situation = ""
  @FocusState private var isFocused: Bool

  let source: CallSource
  let title: String
  let topics: [String]
  var intro: CallIntro?
  var practice: PracticeCall?
  var previewId: String?
  var plusRequired = false
  let refresh: (CallSource) -> Void
  let start: (String, CallIntent) -> Void

  static let topicQuestion = LocalizedStringResource(
    "What do you want to talk about?", table: "Voice")
  static let aboutUnit = LocalizedStringResource(
    "A short voice call with an AI character, about this unit.", table: "Voice")

  private var isExam: Bool {
    switch source {
    case .examSpeaking, .speakingMock: true
    case .checkpoint, .personal, .practice: false
    }
  }

  /// The learner's other calls, offered while they choose what to talk about.
  private var calls: Resource<UnitCalls>? {
    guard case .personal(let goalId, nil) = source else { return nil }
    return voice.unitCalls(goalId: goalId)
  }

  private var limited: HelpLimit? {
    if case .limit(let limit) = visit.refusal { return limit }
    return practice?.helpLimit
  }

  private var paused: Bool { practice?.paused == true || visit.refusal == .callsPaused }

  private var writingLimited: Bool {
    source.choosesSituation && practice?.helpLimit == nil && limited?.needsAccount == false
  }

  private var picked: Int {
    minutes ?? practice?.defaultMinutes ?? intro?.minutes ?? 1
  }

  private var lock: CallLock? {
    if paused || limited != nil { return nil }
    if plusRequired || visit.refusal == .plusRequired {
      switch source {
      case .checkpoint: return .planned
      case .practice, .personal: return .longer
      case .examSpeaking, .speakingMock: return .exam
      }
    }
    if practice?.plusMinutes.contains(picked) == true,
      practice?.minutes.contains(picked) != true
    {
      return .longer
    }
    return nil
  }

  private var problem: BarNote? {
    if let refusal = visit.refusal, !paused, limited == nil, refusal != .plusRequired {
      return BarNote(
        LocalizedStringResource(
          "The call didn’t start. Try again in a moment.", table: "Voice"))
    }
    return nil
  }

  /// What stops the call, over the way on.
  private var gate: BarNote? {
    guard paused || limited != nil || lock != nil else { return nil }
    return BarNote {
      CallGate(
        paused: paused, limit: limited, lock: lock, limitKind: writingLimited ? nil : .callTime)
    }
  }

  var body: some View {
    Group {
      if visit.writing && visit.request.isRunning {
        WritingWait(
          title: Text("Getting your call ready", tableName: "Voice"),
          hint: Text("This takes about half a minute.", tableName: "Voice")
        )
        .scenePadding()
        .lonePage()
      } else if let intro {
        ConversationIntro(
          intro: intro, lock: lock, microphoneOff: visit.micBlocked ? intro.character.name : nil,
          barNote: problem, lengths: lengths,
          minutes: Binding(
            get: { picked },
            set: {
              minutes = $0
              if visit.refusal == .plusRequired { visit.request.outcome = nil }
            }), paused: paused, limit: limited
        ) { actions }
        .disabled(visit.request.isRunning)
      } else {
        ZoonkList {
          if source.choosesSituation {
            composer
          } else {
            Section {
              PageHeader(title)
              if case .practice = source {
                Text(Self.aboutUnit).foregroundStyle(.mutedForeground)
              }
            }
            if isExam, !topics.isEmpty {
              Section {
                ForEach(topics, id: \.self) { topic in
                  Label(topic, systemImage: "circle")
                }
              } header: {
                SectionTitle(
                  Text("What you’ll practice", tableName: "Voice", comment: "Topics for a call"))
              }
            }
          }
        }
        .loads(calls.map { [$0] } ?? [], refreshable: false)
        .bottomBar(note: problem ?? gate) { actions }
        .lonePage()
      }
    }
    .studySkipOptions(
      visit.request.isRunning ? nil : source.preparation.blockId.map { .task(blockID: $0) }
    )
    .onChange(of: phase, initial: true) { visit.scene($1) }
    .onVisitEnd { visit.leave() }
    .clearsRefusal { visit.request.outcome = nil }
    .task(id: limited?.availableAt) {
      if let date = limited?.availableAt, date > .now {
        try? await Task.sleep(for: .seconds(date.timeIntervalSinceNow))
        guard !Task.isCancelled else { return }
        if writingLimited {
          visit.request.outcome = nil
        } else {
          refresh(source)
        }
      }
    }
  }

  private var lengths: [Int] {
    guard let practice, !paused, limited == nil else { return [] }
    return Array(Set(practice.minutes + practice.plusMinutes)).sorted()
  }

  @ViewBuilder private var composer: some View {
    Section {
      PageHeader(Self.topicQuestion)
      MultilineTextField(
        text: $situation, limit: 240, lines: 3...8,
        prompt: Text(
          "Order breakfast, buy a train ticket…", tableName: "Voice",
          comment:
            "Placeholder in the field where a learner types what they want to talk about in a voice call: two everyday examples."
        ), label: Text(Self.topicQuestion)
      )
      .focused($isFocused)
      .padding(12)
      .inputPanel(isFocused: isFocused)
      .listRowSeparator(.hidden)

      if let calls = calls?.value, let written = calls.personal?.value1 {
        topic(
          written.title, symbol: "pencil",
          source: .personal(goalId: calls.goalId, scenarioId: written.scenarioId))
      }
    }

    if let calls = calls?.value, !calls.earlier.isEmpty {
      Section {
        ForEach(calls.earlier, id: \.chapterId) { unit in
          topic(
            unit.title, symbol: "phone",
            source: .practice(chapterId: unit.chapterId, goalId: calls.goalId))
        }
      } header: {
        SectionTitle(
          Text(
            "From your lessons", tableName: "Voice",
            comment:
              "Title over a list of situations the learner already studied, each a voice call they can start."
          ))
      }
    }
  }

  private func topic(_ title: String, symbol: String, source: CallSource) -> some View {
    Button {
      refresh(source)
    } label: {
      ListRow(title) { RowSymbol(symbol) }.disclosureChevron()
    }
  }

  @ViewBuilder private var actions: some View {
    if !paused {
      if let limited {
        if limited.needsAccount || limited.offersSubscription {
          LimitLogIn(limit: limited)
          LimitWayOn(limit: limited).buttonStyle(.mainAction)
        }
      } else if lock != nil {
        SubscribeButton().buttonStyle(.mainAction)
      } else if let intro {
        if visit.micBlocked {
          CallMicrophoneOff { call(intro, typing: true) }
            .disabled(visit.request.isRunning)
        } else {
          BusyButton(isBusy: visit.request.isRunning) {
            call(intro, typing: false)
          } label: {
            CallButtonTitle(callee: intro.callsCharacter ? intro.character.name : nil)
          }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
        }
      } else {
        Button {
          visit.prepare(source, situation: situation, voice: voice, onReady: refresh)
        } label: {
          Text(
            "Continue", tableName: "Voice", comment: "Gets the call ready, then shows who answers")
        }
        .buttonStyle(.mainAction)
        .disabled(
          source.choosesSituation
            && situation.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        )
        .keyboardShortcut(.defaultAction)
      }
    }
  }

  private func call(_ intro: CallIntro, typing: Bool) {
    guard let input = source.start(minutes: picked, previewId: previewId) else { return }
    var preview = intro
    preview.minutes = picked
    visit.call(input, intent: CallIntent(intro: preview, typing: typing), voice: voice) {
      id, intent in
      if let id { start(id, intent) } else { refresh(source) }
    }
  }
}
