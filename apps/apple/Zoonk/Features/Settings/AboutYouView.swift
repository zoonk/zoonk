import SwiftUI

/// Settings › About you: what the learner told Zoonk about themselves, each question opening its
/// onboarding screen with Save.
struct AboutYouView: View {
  let open: (ProfileQuestion) -> Void
  let openMemory: () -> Void

  @Environment(SettingsStore.self) private var settings
  @Environment(\.stacksContent) private var isStacked
  /// Main's `max-w-[55%]`: a long answer cuts off at about half the row. A row's value keeps its
  /// whole width otherwise, and a long one would push the row wider than the screen. Stacked, it
  /// has the words' column under them.
  @ScaledMetric(relativeTo: .body) private var summaryWidth = 160

  var body: some View {
    ZoonkList {
      Section {
        PageHeader(
          aboutYouTitle,
          supporting: Text(
            "Your answers shape your examples and your buddy.", tableName: "AboutYou"))
      }

      if let profile = settings.profileQuestions.value {
        Section {
          AnsweredTally(profile: profile)
        }

        if !profile.memoryEnabled {
          Section {
            VStack(alignment: .leading, spacing: 12) {
              Text(
                "“Your day” and “For fun” need Memory.", tableName: "AboutYou",
                comment: "About you while memory is off: the two groups it can't change"
              )
              .typeStyle(.note)

              Button(action: openMemory) {
                Text(
                  "Turn on Memory", tableName: "AboutYou",
                  comment: "About you while memory is off: opens Memory to turn it on")
              }
              .buttonStyle(.outline)
              .controlSize(.small)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .noticeCard()
          }
        }

        group(
          Text("Your day", tableName: "AboutYou", comment: "About you group: work, studies, tools"),
          [.work, .studies, .tools], in: profile)
        group(
          Text(
            "For fun", tableName: "AboutYou", comment: "About you group: what the learner likes"),
          [.watch, .listen, .play, .read, .activities], in: profile)
        group(
          Text(
            "How you learn", tableName: "AboutYou",
            comment: "About you group: conditions and what helps the learner learn"),
          [.addressForm, .conditions, .learningSupport], in: profile)
      }
    }
    .barTitleAfterHero(
      String(localized: "About you", table: "AboutYou", comment: "Title of the About you page")
    )
    .overlay {
      SettingsLoadingState(state: settings.profileQuestions.state) {
        Task {
          await settings.profileQuestions.refresh()
        }
      }
    }
    .loads(settings.profileQuestions)
  }

  private func group(
    _ title: Text, _ questions: [ProfileQuestion], in profile: ProfileQuestions
  ) -> some View {
    Section {
      ForEach(questions, id: \.self) { question in
        if let view = profile.questions.first(where: { $0.id == question }) {
          QuestionRow(
            view: view, isEditable: !question.isBiography || profile.memoryEnabled,
            summaryWidth: summaryWidth, isStacked: isStacked
          ) {
            open(question)
          }
        }
      }
    } header: {
      SectionTitle(title)
    }
  }
}

/// Main's `AnsweredTally`: how many questions have an answer, as a number over one cell each.
private struct AnsweredTally: View {
  let profile: ProfileQuestions

  var body: some View {
    let listed = ProfileQuestion.aboutYouOrder.compactMap { question in
      profile.questions.first { $0.id == question }
    }
    let answered = listed.count { $0.status == .answered }

    VStack(alignment: .leading, spacing: 12) {
      LeadReadout(
        text: String(
          localized: "\(answered) of \(listed.count) answered", table: "AboutYou",
          locale: .appLanguage,
          comment:
            "About you's readout: how many of its questions the learner answered, such as “4 of 11 answered”; the words after the number show smaller."
        ), lead: answered.formatted(.number.locale(.appLanguage)))

      MeterParts(
        parts: listed.indices.map {
          MeterParts.Part(fill: $0 < answered ? .color(Color(.foreground).opacity(0.6)) : .track)
        }
      )
      .accessibilityHidden(true)
    }
    .accessibilityElement(children: .combine)
  }
}

/// An answered question shows what's saved and opens it; one never answered ends in a plus, its
/// mark and name quiet. Without memory, the questions about the learner's life don't open.
private struct QuestionRow: View {
  let view: ProfileQuestionView
  let isEditable: Bool
  let summaryWidth: Double
  let isStacked: Bool
  let open: () -> Void

  var body: some View {
    let summary = AboutYouCopy.summary(view)
    let isOpen = summary == nil
    let isQuiet = isOpen || !isEditable

    Button(action: open) {
      Group {
        if isOpen {
          row(summary: nil, isQuiet: isQuiet).disclosurePlus()
        } else {
          row(summary: summary, isQuiet: isQuiet).disclosureChevron()
        }
      }
    }
    .foregroundStyle(.primary)
    .disabled(!isEditable)
  }

  private func row(summary: Text?, isQuiet: Bool) -> some View {
    ListRow(
      AboutYouCopy.rowName(view.id).foregroundStyle(
        isQuiet ? Color.mutedForeground : Color(.foreground))
    ) {
      RowSymbol(view.id.symbolName)
        .foregroundStyle(isQuiet ? Color.faint : Color(.foreground))
    } trailing: {
      if let summary {
        summary
          .typeStyle(.meta)
          .lineLimit(1)
          .frame(
            maxWidth: isStacked ? .infinity : summaryWidth,
            alignment: isStacked ? .leading : .trailing)
      }
    }
  }
}

extension ProfileQuestion {
  /// About you's questions in its list's order.
  static let aboutYouOrder: [ProfileQuestion] = [
    .work, .studies, .tools, .watch, .listen, .play, .read, .activities, .addressForm, .conditions,
    .learningSupport,
  ]

  fileprivate var symbolName: String {
    switch self {
    case .unrecognized: "questionmark.circle"
    case .work: "briefcase"
    case .studies: "graduationcap"
    case .tools: "wrench.adjustable"
    case .watch: "tv"
    case .listen: "headphones"
    case .play: "gamecontroller"
    case .read: "book"
    case .activities: "party.popper"
    case .addressForm: "bubble.left"
    case .conditions: "heart.text.square"
    case .learningSupport: "lightbulb"
    }
  }
}

private var aboutYouTitle: LocalizedStringResource {
  LocalizedStringResource("About you", table: "AboutYou", comment: "Title of the About you page")
}

struct AboutYouQuestionView: View {
  let question: ProfileQuestion
  /// Opened from Today for this goal: Skip saves it as skipped there, so Today asks the next one.
  var skipsForGoal: String?

  @Environment(SettingsStore.self) private var settings
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(TodayStore.self) private var today
  @Environment(\.dismiss) private var dismiss
  @State private var draft: ProfileDraft?
  @State private var saving = VisitRequest<Bool>()

  var body: some View {
    let state = settings.profileQuestions.freshState

    Group {
      if case .loaded(let profile) = state,
        let view = profile.questions.first(where: { $0.id == question })
      {
        let draft = Binding {
          self.draft ?? ProfileDraft(view, memoryEnabled: profile.memoryEnabled)
        } set: {
          self.draft = $0
        }
        let canEdit = profile.memoryEnabled || !question.isBiography
        let canSave =
          canEdit
          && draft.wrappedValue.savesAChange(view, memoryEnabled: profile.memoryEnabled)

        QuestionForm {
          ProfileQuestionSections(
            view: view,
            // As in onboarding, Skip is the answer that declines, so no row says the same.
            context: ProfileScreenContext(
              skipDeclines: skipsForGoal != nil, memoryEnabled: profile.memoryEnabled,
              inSettings: true),
            draft: draft
          )
          .onSubmit {
            if canSave, !saving.isRunning {
              save(draft.wrappedValue)
            }
          }
        } buttons: {
          StepButtons(
            canContinue: canSave,
            continueLabel: Text(
              "Save", tableName: "AboutYou", comment: "Saves an About you answer"),
            // As on main, Today's question offers Skip as a button beside Save, not onboarding's quiet one.
            skipLabel: Text(
              "Skip", tableName: "Onboarding", comment: "Skips an optional onboarding question"),
            onContinue: { save(draft.wrappedValue) },
            onSkip: skipsForGoal.map { goalID in { skip(goalID: goalID) } })
        }
        .sendsAnswer(isSaving: saving.isRunning, failed: saving.outcome == false)
      } else {
        SettingsLoadingState(state: state) {
          Task {
            await settings.profileQuestions.refresh()
          }
        }
      }
    }
    .onDisappear { saving.leave() }
    // The question heads the screen, so the bar doesn't repeat its row's name over it.
    .barName(AboutYouCopy.rowName(question))
    .loads(settings.profileQuestions)
  }

  private func save(_ draft: ProfileDraft) {
    saving.run {
      await settings.answerProfileQuestion(draft)
    } then: { saved in
      if saved == true { leave() }
    }
  }

  /// Saved as skipped for the goal, so the row doesn't come back with the same question.
  private func skip(goalID: String) {
    guard
      let data = try? JSONSerialization.data(
        withJSONObject: ["question": question.rawValue, "answer": NSNull()]),
      let answer = try? JSONDecoder().decode(OnboardingAnswer.self, from: data)
    else { return }

    saving.run {
      do {
        _ = try await onboarding.answer(answer, goalID: goalID)
        return true
      } catch {
        return false
      }
    } then: { skipped in
      if skipped == true { leave() }
    }
  }

  private func leave() {
    if skipsForGoal != nil {
      Task { await today.today.refresh() }
    }

    dismiss()
  }
}

extension ProfileDraft {
  /// About you's Save: an answer that can be saved and saves something other than what's saved,
  /// so one opened and put back as it was never saves again. It compares what saving sends (hidden
  /// fields dropped, text trimmed), with picks in any order except studies, whose order is their
  /// fields' order. Nothing saved (never answered, or its facts deleted in Memory) isn't a
  /// decline, so anything picked, typed or declined changes it.
  func savesAChange(_ view: ProfileQuestionView, memoryEnabled: Bool = true) -> Bool {
    let saved = ProfileDraft(view, memoryEnabled: memoryEnabled)
    let keepsOrder = question == .studies

    guard canSave(view) else {
      return false
    }

    if saved.isEmpty && view.status != .declined {
      return !isEmpty
    }

    return Self.canonical(answer, keepsOrder: keepsOrder)
      != Self.canonical(saved.answer, keepsOrder: keepsOrder)
  }

  /// An answer as sorted-key JSON, its lists sorted unless their order is part of the answer.
  private static func canonical(_ answer: [String: Any], keepsOrder: Bool) -> Data? {
    func sorted(_ value: Any) -> Any {
      switch value {
      case let list as [Any]:
        let items = list.map(sorted)
        return keepsOrder ? items : items.sorted { json($0) < json($1) }
      case let object as [String: Any]:
        return object.mapValues(sorted)
      default:
        return value
      }
    }

    func json(_ value: Any) -> String {
      (try? JSONSerialization.data(
        withJSONObject: value, options: [.sortedKeys, .fragmentsAllowed]))
        .flatMap { String(data: $0, encoding: .utf8) } ?? ""
    }

    return try? JSONSerialization.data(withJSONObject: sorted(answer), options: .sortedKeys)
  }
}

private enum AboutYouCopy {
  static func rowName(_ question: ProfileQuestion) -> Text {
    switch question {
    case .unrecognized: Text(verbatim: "")
    case .addressForm:
      Text(
        "How we address you", tableName: "AboutYou",
        comment:
          "About you row: which grammatical forms (feminine, masculine or neutral wording) the app uses for words about the learner"
      )
    case .work:
      Text("What you do now", tableName: "AboutYou", comment: "About you row: work or study")
    case .tools:
      Text("Apps and tools", tableName: "AboutYou", comment: "About you row")
    case .studies:
      Text("What you’ve studied", tableName: "AboutYou", comment: "About you row")
    case .watch:
      Text("What you watch", tableName: "AboutYou", comment: "What the learner likes to watch.")
    case .listen:
      Text(
        "What you listen to", tableName: "AboutYou",
        comment: "What the learner likes to listen to.")
    case .play:
      Text("What you play", tableName: "AboutYou", comment: "What the learner likes to play.")
    case .read:
      Text("What you read", tableName: "AboutYou", comment: "What the learner likes to read.")
    case .activities:
      Text(
        "What you do for fun", tableName: "AboutYou",
        comment: "What the learner likes to do for fun.")
    case .conditions:
      Text(
        "Conditions", tableName: "AboutYou",
        comment: "Health conditions or disabilities the learner chose to save.")
    case .learningSupport:
      Text("What helps you learn", tableName: "AboutYou", comment: "About you row")
    }
  }

  /// What's saved, short, or nil when nothing is. Conditions show only how many and the address
  /// form only that it's saved, never which, so the list is safe on a shared screen.
  static func summary(_ view: ProfileQuestionView) -> Text? {
    if view.status == .declined {
      return Text(
        "Not shared", tableName: "AboutYou", comment: "About you row value for a declined question")
    }

    let label = { (id: String) in view.options.first { $0.id == id }?.label ?? id }
    let saved = view.saved
    let favorites = ProfileDraft.favorites(in: saved.text)

    let parts: [String] =
      switch view.id {
      case .unrecognized: []
      case .work:
        saved.text.isEmpty ? saved.picks.map(label) : [saved.text]
      case .studies:
        [
          saved.studies.map { $0.subject ?? label($0.field) }.formatted(
            .list(type: .and, width: .narrow))
        ]
      case .addressForm, .conditions:
        []
      case .learningSupport:
        saved.picks.isEmpty
          ? [saved.text] : [saved.picks.map(label).formatted(.list(type: .and, width: .narrow))]
      case .tools:
        [(saved.picks.map(label) + favorites).formatted(.list(type: .and, width: .narrow))]
      case .watch, .listen, .play, .read, .activities:
        [saved.picks.map(label), favorites].filter { !$0.isEmpty }.map {
          $0.formatted(.list(type: .and, width: .narrow))
        }
      }

    if view.id == .addressForm, !saved.picks.isEmpty {
      return Text(
        "Saved", tableName: "AboutYou",
        comment:
          "[item-status] About you row value: how to address the learner is saved, without showing it"
      )
    }

    if view.id == .conditions, !saved.picks.isEmpty {
      return Text(
        "\(saved.picks.count) saved", tableName: "AboutYou",
        comment: "About you row value: how many conditions are saved")
    }

    let summary = parts.filter { !$0.isEmpty }

    guard !summary.isEmpty else {
      return nil
    }

    return Text(verbatim: summary.joined(separator: "\u{00A0}· "))
  }
}
