import SwiftUI

struct CallPreview: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(\.scenePhase) private var phase
  @Environment(\.isCoveredByTask) private var covered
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
          "The call didn't start. Try again in a moment.", table: "Voice"))
    }
    return nil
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
            Section { PageHeader(title) }
            if !topics.isEmpty {
              Section {
                ForEach(topics, id: \.self) { topic in
                  Label(topic, systemImage: "circle")
                }
              } header: {
                SectionTitle(
                  Text("What you'll practice", tableName: "Voice", comment: "Topics for a call"))
              }
            }
          }
          if paused || limited != nil || lock != nil {
            Section {
              CallGate(
                paused: paused, limit: limited, lock: lock,
                limitKind: writingLimited ? nil : .callTime)
            }
          }
        }
        .bottomBar(note: problem) { actions }
        .lonePage()
      }
    }
    .studySkipOptions(
      visit.request.isRunning ? nil : source.preparation.blockId.map { .task(blockID: $0) }
    )
    .onChange(of: phase, initial: true) { visit.scene($1) }
    .onChange(of: covered) { if covered { visit.leave() } }
    .onDisappear { visit.leave() }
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
    let heading = Text(
      "Choose a situation", tableName: "Voice", comment: "Choose a private call topic")
    Section {
      PageHeader(heading)
      TextField(text: $situation, prompt: Text(verbatim: ""), axis: .vertical) { heading }
        .textFieldStyle(.plain)
        .lineLimit(4...8)
        .focused($isFocused)
        .padding(12)
        .inputPanel(isFocused: isFocused)
        .onChange(of: situation) { _, text in
          if text.utf16.count > 240 {
            situation = String(text.prefix(whileWithinUTF16: 240))
          }
        }
    }
    Section {
      example(
        String(localized: "Order breakfast", table: "Voice", comment: "Example situation"),
        symbol: "cup.and.saucer")
      example(
        String(localized: "Buy a train ticket", table: "Voice", comment: "Example situation"),
        symbol: "tram")
    } header: {
      SectionTitle(Text("Examples", tableName: "Voice", comment: "Example situations for a call"))
    }
  }

  private func example(_ text: String, symbol: String) -> some View {
    Button {
      situation = text
      isFocused = true
    } label: {
      Label(text, systemImage: symbol)
    }
  }

  @ViewBuilder private var actions: some View {
    if !paused {
      if let limited {
        if limited.needsAccount || limited.offersSubscription {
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
            "Get the call ready", tableName: "Voice",
            comment: "Write the scenario before the learner calls")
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

extension String {
  fileprivate func prefix(whileWithinUTF16 limit: Int) -> Substring {
    var length = 0
    return prefix { character in
      length += character.utf16.count
      return length <= limit
    }
  }
}
