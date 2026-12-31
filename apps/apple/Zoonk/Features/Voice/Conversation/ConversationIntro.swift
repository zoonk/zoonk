import SwiftUI
import UIKit

/// What a call's intro shows: from the call, or from a checkpoint's read before the call is made.
struct CallIntro {
  struct Character: Equatable {
    let name: String
    let place: String
    let role: String
  }

  let character: Character
  /// Nil before a checkpoint's call is made.
  let conversationId: String?
  let level: String
  var minutes: Int
  let objectives: LanguageConversation.ObjectivesPayload
  let situation: String
  let speakingTask: Components.Schemas.ExamSpeakingTask?
  /// A role-play call, not an exam's.
  let callsCharacter: Bool
  let targetLanguage: String
  let title: String

  init(_ conversation: LanguageConversation) {
    let character = conversation.character
    self.character = Character(name: character.name, place: character.place, role: character.role)
    conversationId = conversation.id
    level = conversation.level.rawValue
    minutes = conversation.minutes
    objectives = conversation.objectives ?? []
    situation = conversation.situation
    speakingTask = conversation.speakingTask
    callsCharacter = conversation.callsCharacter
    targetLanguage = conversation.targetLanguage
    title = conversation.title
  }

  init(_ intro: Components.Schemas.LanguageConversationIntro) {
    let character = intro.character
    self.character = Character(name: character.name, place: character.place, role: character.role)
    conversationId = nil
    level = intro.level.rawValue
    minutes = intro.minutes
    objectives = []
    situation = intro.situation
    speakingTask = intro.examTask?.value1
    callsCharacter = intro.examTask == nil && intro.kind != .speakingMock
    targetLanguage = intro.targetLanguage
    title = intro.title
  }
}

struct ConversationIntro<Footer: View>: View {
  let intro: CallIntro
  var lock: CallLock?
  /// Whom the learner would call with the microphone blocked: how to go on takes the note's place.
  var microphoneOff: String?
  /// What the bar's last tap couldn't do, over its buttons.
  var barNote: BarNote?
  var lengths: [Int] = []
  var minutes: Binding<Int>?
  var paused = false
  var limit: HelpLimit?
  @ViewBuilder let footer: Footer

  @AccessibilityFocusState private var isStopFocused: Bool

  var body: some View {
    if intro.callsCharacter {
      page.lonePage()
    } else {
      PaneSplit {
        ZoonkList {
          about
        }
      } secondary: {
        ZoonkList {
          task
          gate
        }
        .bottomBar(note: barNote) { footer }
      } single: {
        page
      }
    }
  }

  private var page: some View {
    ZoonkList {
      about
      task
      gate
    }
    .bottomBar(note: barNote) { footer }
  }

  private var lengthChip: Chip? {
    guard intro.callsCharacter, minutes == nil || lengths.isEmpty else { return nil }
    return Chip(Text(callLength(minutes: intro.minutes, level: intro.level)))
  }

  @ViewBuilder
  private var about: some View {
    Section {
      PageHeader(
        intro.speakingTask.map {
          speakingTaskActivity($0.task.activity, officialName: $0.task.name)
        } ?? intro.title, chip: lengthChip)
      AccessibilityStack(spacing: 12) {
        CharacterRow(intro: intro, isTalking: false)
          .frame(maxWidth: .infinity, alignment: .leading)
        if let task = intro.speakingTask?.task {
          Text(speakingTaskMinutes(min: task.minutes.min, max: task.minutes.max))
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        } else if !intro.callsCharacter {
          Text(studyDuration(minutes: intro.minutes))
            .typeStyle(.note)
        }
      }
      if intro.speakingTask == nil {
        Text(intro.situation)
          .typeStyle(.reading)
          .layoutBlock(.readout, text: Text(intro.situation))
      }
    }

    if let examTask = intro.speakingTask, examTask.task.prepMinutes > 0,
      let conversationId = intro.conversationId
    {
      ExamPrepTimer(cardId: conversationId, task: examTask.task)
    }
  }

  @ViewBuilder
  private var task: some View {
    if let examTask = intro.speakingTask {
      Section {
        ExamTaskCard(card: examTask.card)
          .typesettingLanguage(.init(identifier: examTask.language))
      } header: {
        SectionTitle(
          Text("Your task", tableName: "Voice", comment: "The speaking task to do on this call"))
      }
      LastResultSection()
    } else if !intro.objectives.isEmpty {
      Section {
        ForEach(intro.objectives, id: \.label) { objective in
          Label {
            VStack(alignment: .leading, spacing: 2) {
              Text(objective.label)
                .typesettingLanguage(.init(identifier: intro.targetLanguage))
              if objective.description != objective.label {
                Text(objective.description).typeStyle(.note).foregroundStyle(.mutedForeground)
              }
            }
          } icon: {
            Image(systemName: "circle").foregroundStyle(.mutedForeground)
          }
        }
      } header: {
        SectionTitle(Text("Call goals", tableName: "Voice", comment: "Goals for the conversation"))
      }
    }
    if let minutes, !lengths.isEmpty, intro.callsCharacter {
      Section {
        FlowLayout(spacing: 8) {
          ForEach(lengths, id: \.self) { length in
            ToggleChip(
              isOn: minutes.wrappedValue == length, kind: .one,
              action: { minutes.wrappedValue = length }
            ) {
              Text(studyDuration(minutes: length))
            }
          }
        }
        .layoutCellControl("chips")
      } header: {
        SectionTitle(
          Text("Call length", tableName: "Plan", comment: "Picks the practice call’s length"))
      }
    }
  }

  @ViewBuilder private var gate: some View {
    if paused || lock != nil || limit != nil {
      Section { CallGate(paused: paused, limit: limit, lock: lock) }
    } else if let microphoneOff {
      Section {
        GateWords(title: CallMicrophoneOff.title, line: CallMicrophoneOff.text(name: microphoneOff))
          .accessibilityFocused($isStopFocused)
          .onAppear { isStopFocused = true }
      }
    }
  }
}

enum CallLock {
  case planned, longer, exam

  init(_ conversation: LanguageConversation) {
    if conversation.speakingTask != nil || conversation.kind == .speakingMock {
      self = .exam
    } else if conversation.planned == true || conversation.kind == .checkpoint {
      self = .planned
    } else {
      self = .longer
    }
  }

  var title: Text {
    switch self {
    case .planned: Text("This call needs a subscription", tableName: "Voice")
    case .longer:
      Text(
        "Longer calls need a subscription", tableName: "Plan",
        comment: "A free learner picked a practice call length their plan doesn’t include")
    case .exam: Text("Speaking practice needs a subscription", tableName: "Voice")
    }
  }

  var line: Text? {
    self == .planned ? Text("Your plan goes on without it.", tableName: "Voice") : nil
  }
}

struct CallGate: View {
  let paused: Bool
  let limit: HelpLimit?
  let lock: CallLock?
  var limitKind: HelpLimit.Kind? = .callTime

  var body: some View {
    if paused {
      CallsPaused()
    } else if let limit {
      let words = limit.words(limitKind)
      GateWords(title: words.title.map(Text.init), line: words.line.map(Text.init))
        .announcesAlert(words.said)
    } else if let lock {
      GateWords(title: lock.title, line: lock.line)
    }
  }
}

struct CallButtonTitle: View {
  let callee: String?

  var body: some View {
    if let callee {
      Text(
        "Call \(callee)", tableName: "Voice",
        comment: "[practice-call] Starts a live practice call with the lesson's character.")
    } else {
      Text("Start call", tableName: "Voice")
    }
  }
}

/// A call whose microphone is blocked goes on by typing; its words show in the intro.
struct CallMicrophoneOff: View {
  @Environment(\.openURL) private var openURL

  let onType: (() -> Void)?

  static var title: Text {
    Text(
      "Your microphone is off", tableName: "Voice")
  }

  static func text(name: String) -> Text {
    Text(
      "Allow the microphone in Settings to talk with \(name), or do this call by typing.",
      tableName: "Voice", comment: "[ios-permission] How to do a call with the microphone blocked")
  }

  var body: some View {
    Button {
      if let url = URL(string: UIApplication.openSettingsURLString) {
        openURL(url)
      }
    } label: {
      Text(
        "Open Settings", tableName: "Voice",
        comment:
          "[system-settings] Opens the app’s page in iOS Settings to manage microphone access.")
    }
    .buttonStyle(.outline)

    if let onType {
      Button(action: onType) {
        Text("Type instead", tableName: "Voice")
      }
      .buttonStyle(.mainAction)
    }
  }
}

struct CharacterRow: View {
  let symbol: String?
  let name: String
  var detail: Text?
  var facts: [String] = []
  var isTalking = false
  @ScaledMetric(relativeTo: .subheadline) private var markSize = 32.0

  init(intro: CallIntro, isTalking: Bool) {
    let role = intro.speakingTask?.task.role
    symbol = role.map { Self.symbol(isPartner: $0 == .partner) }
    name = intro.character.name
    detail = role.flatMap { Self.role($0) }
    facts = role == nil ? [intro.character.role, intro.character.place].filter { !$0.isEmpty } : []
    self.isTalking = isTalking
  }

  /// Whom an exam's task is with, before its card names them; no words for a role this version
  /// doesn't know.
  init(role: Components.Schemas.SpeakingPaperTask.RolePayload) {
    symbol = Self.symbol(isPartner: role == .partner)
    name =
      switch role {
      case .partner: String(localized: "With another candidate (AI)", table: "Voice")
      case .examiner: String(localized: "With an examiner (AI)", table: "Voice")
      case .unrecognized: ""
      }
  }

  private static func symbol(isPartner: Bool) -> String {
    isPartner ? "person.2" : "person.badge.checkmark"
  }

  /// Whom the AI plays; nothing for a role this version doesn't know.
  static func role(_ role: Components.Schemas.SpeakingTask.RolePayload) -> Text? {
    switch role {
    case .examiner:
      Text(
        "Examiner (AI)", tableName: "Voice",
        comment: "Whom the AI plays in an exam task, in place of a human examiner")
    case .partner:
      Text(
        "Other candidate (AI)", tableName: "Voice",
        comment: "Whom the AI plays in an exam task, in place of a real candidate")
    case .unrecognized: nil
    }
  }

  var body: some View {
    HStack(spacing: 12) {
      Group {
        if let symbol {
          Image(systemName: symbol)
        } else {
          Text(name.prefix(1).uppercased())
        }
      }
      .typeStyle(.note.weight(.medium))
      .frame(width: markSize, height: markSize)
      .background(Color.muted, in: .circle)
      .overlay {
        Circle().strokeBorder(isTalking ? Color.mutedForeground : .clear, lineWidth: 1.5)
      }
      .accessibilityHidden(true)
      .layoutPart(.mark, words: false)

      VStack(alignment: .leading, spacing: 2) {
        Text(name)
          .typeStyle(.body.weight(.medium))
          .layoutPart(.label, text: Text(name))

        if detail != nil || !facts.isEmpty {
          Group {
            if let detail { detail } else { FactSegments(facts) }
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .layoutPart(.note)
        }
      }
    }
    .accessibilityElement(children: .combine)
    .layoutRow(.listGroup)
  }
}

func callLength(minutes: Int, level: String) -> String {
  String(
    localized: "\(studyDuration(minutes: minutes))\u{00A0}· Level \(level)",
    table: "Voice", comment: "A call's length and level, over its title")
}

struct ExamTaskCard: View {
  let card: Components.Schemas.SpeakingCard

  var body: some View {
    if card.instructions.isEmpty && card.photos.isEmpty && card.prompts.isEmpty
      && card.text == nil && card.table == nil
    {
      Text(card.summary)
    }
    ForEach(card.instructions, id: \.self) { line in
      Text(line)
    }

    if let text = card.text {
      VStack(alignment: .leading, spacing: 4) {
        Text(text.title).typeStyle(.body.weight(.semibold))
        Text(text.body)
      }
    }

    if let table = card.table {
      VStack(alignment: .leading, spacing: 8) {
        Text(table.title).typeStyle(.body.weight(.semibold))

        Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 4) {
          GridRow {
            ForEach(table.columns, id: \.self) { column in
              Text(column).typeStyle(.body.weight(.semibold))
            }
          }

          ForEach(Array(table.rows.enumerated()), id: \.offset) { _, row in
            GridRow {
              ForEach(Array(row.enumerated()), id: \.offset) { _, cell in
                Text(cell).typeStyle(.body)
              }
            }
          }
        }
      }
    }

    ForEach(card.prompts, id: \.self) { prompt in
      Label {
        Text(prompt)
      } icon: {
        Image(systemName: "smallcircle.filled.circle")
          .imageScale(.small)
      }
    }

    ForEach(card.photos, id: \.url) { photo in
      AsyncImage(url: URL(string: photo.url)) { image in
        image.resizable().scaledToFit()
      } placeholder: {
        Color.muted
          .aspectRatio(4 / 3, contentMode: .fit)
      }
      .clipShape(.rect(cornerRadius: Radius.md, style: .continuous))
      .accessibilityLabel(photo.alt)
    }
  }
}
