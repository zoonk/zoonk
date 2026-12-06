import SwiftUI

struct MistakesScreen: View {
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(LearnerSummaryStore.self) private var summary
  @State private var lesson = NotebookLesson()
  @State private var showsFixed = false

  private var goalId: String? { summary.summary.value?.activeGoalID }

  private func mistakes(fixed: Bool) -> Resource<Components.Schemas.MistakeList> {
    practice.mistakes(goalId: goalId, fixed: fixed)
  }

  var body: some View {
    let open = mistakes(fixed: false)
    let fixed = mistakes(fixed: true)
    let pattern = goalId.map { practice.pattern(goalId: $0) }

    // The list to fix keeps its rows, and what's open in them, as the fixed list comes and goes.
    // Side by side, the two need no picker between them.
    PaneBeside(paneEdge: .trailing, primaryShare: 0.55) {
      ZoonkList {
        listTitle(fixed: true, counts: fixed.value?.counts)
        MistakeListSections(resource: fixed, goalId: goalId, fixed: true)
      }
      .loads(fixed)
    } content: { isBeside in
      let showsFixedHere = showsFixed && !isBeside
      let shown = showsFixedHere ? fixed : open

      ZoonkList {
        if isBeside {
          listTitle(fixed: false, counts: open.value?.counts)
        }

        Section {
          PageHeader(title)
        }

        if let counts = open.value?.counts, counts.open + counts.fixed > 0 {
          Section {
            MistakesTally(fixed: counts.fixed, open: counts.open)
              .listRowBackground(Color.clear)
          }
        }

        if !isBeside {
          picker()
        }

        if !showsFixedHere {
          patternSection(pattern)
        }

        MistakeListSections(resource: shown, goalId: goalId, fixed: showsFixedHere)
      }
      .loads(shown)
    }
    .bottomBar {
      if let ready = open.value?.availability.ready, ready > 0 {
        Button {
          hooks.navigate(.mistakePractice(.notebook))
        } label: {
          Text(
            "Practice \(ready) mistakes", tableName: "Practice",
            comment:
              "Opens practice on the mistakes that are ready to fix, saying how many, such as “Practice 3 mistakes”."
          )
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Mistakes notebook", table: "Practice",
        comment: "Title of the mistakes notebook.")
    )
    .modifier(LoadsPattern(pattern: pattern))
    .environment(lesson)
    .onDisappear { lesson.leave() }
  }

  private var title: LocalizedStringResource {
    LocalizedStringResource(
      "Mistakes notebook", table: "Practice", comment: "Title of the mistakes notebook.")
  }

  private func picker() -> some View {
    Section {
      Picker(selection: $showsFixed) {
        Text("To fix", tableName: "Practice", comment: "Notebook list of open mistakes.")
          .tag(false)
        Text(
          "Fixed", tableName: "Practice", comment: "[notebook-tab] Notebook list of fixed mistakes."
        )
        .tag(true)
      } label: {
        Text(
          "Mistakes", tableName: "Practice",
          comment: "VoiceOver name of the notebook's list picker.")
      }
      .pickerStyle(.segmented)
    }
    .listRowBackground(Color.clear)
  }

  private func listTitle(fixed: Bool, counts: Components.Schemas.MistakeList.CountsPayload?)
    -> some View
  {
    listName(fixed: fixed, counts: counts)
      .typeStyle(.body.weight(.semibold))
      .listRowBackground(Color.clear)
      .accessibilityAddTraits(.isHeader)
  }

  /// Without a count until the list is read, rather than a 0 that isn't true.
  @ViewBuilder
  private func listName(fixed: Bool, counts: Components.Schemas.MistakeList.CountsPayload?)
    -> some View
  {
    switch (fixed, counts) {
    case (false, let counts?):
      Text(
        "To fix \(counts.open)", tableName: "Practice",
        comment: "Notebook list of open mistakes, with its count.")
    case (false, nil):
      Text("To fix", tableName: "Practice", comment: "Notebook list of open mistakes.")
    case (true, let counts?):
      Text(
        "Fixed \(counts.fixed)", tableName: "Practice",
        comment: "Notebook list of fixed mistakes, with its count.")
    case (true, nil):
      Text(
        "Fixed", tableName: "Practice", comment: "[notebook-tab] Notebook list of fixed mistakes.")
    }
  }

  @ViewBuilder
  private func patternSection(_ pattern: Resource<NoticedPattern>?) -> some View {
    if let noticed = pattern?.value {
      Section {
        PatternRow(pattern: noticed) { hooks.navigate(.pattern(patternId: noticed.id)) }
      }
    }
  }
}

/// A topic's mistakes as dots, pink to fix and blue fixed; past five, one dot and the count.
private struct MistakeDots: View {
  let count: Int
  let fixed: Bool

  var body: some View {
    let dot = Circle().fill(fixed ? Color.success : .destructive).frame(width: 8, height: 8)

    HStack(spacing: count > 5 ? 6 : 4) {
      if count > 5 {
        dot
        Text(count, format: .number)
      } else {
        ForEach(0..<count, id: \.self) { _ in dot }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(count, format: .number))
  }
}

/// Main's `MistakesTally`: how many are left to fix, large, the fixed ones beside it, and a cell a
/// mistake, the fixed ones first; past 24 the cells become one meter.
private struct MistakesTally: View {
  let fixed: Int
  let open: Int

  var body: some View {
    let total = fixed + open

    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .lastTextBaseline, spacing: 12) {
        BigQuantity(
          String(
            localized: "\(open) to fix", table: "Practice",
            comment:
              "The mistakes notebook's readout: how many mistakes are left to fix, such as “3 to fix”."
          ))

        Spacer(minLength: 0)

        if fixed > 0 {
          Text(
            "\(fixed) fixed", tableName: "Practice",
            comment:
              "Beside the mistakes notebook's readout: how many mistakes the learner already fixed, such as “1 fixed”."
          )
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
        }
      }
      .accessibilityElement(children: .combine)

      Group {
        if total > 24 {
          MeterParts(
            parts: [
              .init(weight: Double(fixed), fill: .color(.success)),
              .init(weight: Double(open), fill: .color(.destructive)),
            ], height: 8, gap: 0)
        } else {
          MeterParts(
            parts: (0..<total).map { .init(fill: .color($0 < fixed ? .success : .destructive)) },
            height: 8, gap: 4)
        }
      }
      .accessibilityHidden(true)
    }
  }
}

@MainActor
@Observable
private final class NotebookLesson {
  let request = VisitRequest<MutationResult<String>>()
  private(set) var mistakeId: String?
  private(set) var failed: Set<String> = []

  func leave() {
    request.leave()
    failed.removeAll()
    mistakeId = nil
  }

  func open(_ mistake: Components.Schemas.Mistake, practice: PracticeStore, hooks: PracticeHooks) {
    failed.remove(mistake.id)
    if let lesson = mistake.lesson {
      request.leave()
      hooks.navigate(.lesson(lessonId: lesson.id))
      return
    }

    mistakeId = mistake.id
    request.run {
      await practice.openLesson(mistakeId: mistake.id)
    } then: { result in
      switch result {
      case .done(let id): hooks.navigate(.lesson(lessonId: id))
      case .failed: self.failed.insert(mistake.id)
      case .obsolete, nil: break
      }
    }
  }
}

private struct MistakeListSections: View {
  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @State private var isLoadingMore = false

  let resource: Resource<Components.Schemas.MistakeList>
  let goalId: String?
  let fixed: Bool

  var body: some View {
    if let list = resource.value {
      let labels = PracticeTrueFalseLabels(list.trueFalseLabels.value1)

      if list.data.isEmpty {
        Section {
          Text(emptyText).foregroundStyle(.mutedForeground)
        }
      }

      ForEach(groups(list.data), id: \.key) { group in
        Section {
          ForEach(Array(group.mistakes.enumerated()), id: \.element.id) { position, mistake in
            MistakeEntryView(
              mistake: mistake, labels: labels,
              continuesSet: position > 0 && mistake.snapshot.set != nil
                && group.mistakes[position - 1].snapshot.set?.value1.id
                  == mistake.snapshot.set?.value1.id
            )
          }
        } header: {
          SectionTitle(Text(group.name)) {
            MistakeDots(count: group.mistakes.count, fixed: fixed)
          }
        }
      }

      if list.pagination.hasMore {
        Section {
          BusyButton(isBusy: isLoadingMore, isRow: true) {
            Task { await loadMore() }
          } label: {
            Text("Show more", tableName: "Practice", comment: "Loads the notebook's next page.")
          }
        }
      }
    } else if case .failed(let error) = resource.state {
      PracticeLoadFailureView(error: error, inBar: false) { Task { await resource.refresh() } }
        .listRowBackground(Color.clear)
    } else {
      ProgressView().frame(maxWidth: .infinity).listRowBackground(Color.clear)
    }
  }

  private var emptyText: LocalizedStringResource {
    fixed
      ? LocalizedStringResource(
        "Mistakes you fix in practice show up here.", table: "Practice",
        comment: "Empty fixed list of the notebook.")
      : LocalizedStringResource(
        "Nothing to fix right now. Mistakes from your lessons and reviews show up here.",
        table: "Practice",
        comment: "Empty open list of the notebook.")
  }

  private struct SkillGroup {
    let key: String
    let name: String
    let mistakes: [Components.Schemas.Mistake]
  }

  /// Questions without a skill last.
  private func groups(_ mistakes: [Components.Schemas.Mistake]) -> [SkillGroup] {
    var order: [String] = []
    var bySkill: [String: [Components.Schemas.Mistake]] = [:]

    for mistake in mistakes {
      let key = mistake.skill?.id ?? "none"
      if bySkill[key] == nil { order.append(key) }
      bySkill[key, default: []].append(mistake)
    }

    return order.map { key in
      let mistakes = bySkill[key] ?? []
      return SkillGroup(
        key: key,
        name: mistakes.first?.skill?.name
          ?? String(
            localized: "Other questions", table: "Practice",
            comment: "Notebook group of mistakes without a skill."),
        mistakes: mistakes)
    }
  }

  /// Appends the next page, unless the list was read again while the page loaded.
  private func loadMore() async {
    let resource = resource
    guard let cursor = resource.value?.pagination.nextCursor,
      let identity = session.authenticatedSession
    else { return }

    let revision = resource.revision
    isLoadingMore = true
    defer { isLoadingMore = false }

    guard
      let next = try? await practice.api.mistakes(
        token: identity.bearerToken, goalId: goalId, fixed: fixed,
        cursor: cursor),
      resource.revision == revision
    else { return }

    resource.update { current in
      var merged = next
      merged.data = current.data + next.data
      return merged
    }
  }
}

private struct MistakeEntryView: View {
  /// Words the learner typed or said are plain text, as is a typed question's accepted answer, so
  /// `__init__` keeps its underscores; other answers are item text with their math.
  private static let writtenAnswerFormats: Set = ["spoken", "spokenAnswer", "typed", "typedAnswer"]

  @Environment(NotebookLesson.self) private var lesson
  @Environment(PracticeStore.self) private var practice
  let mistake: Components.Schemas.Mistake
  let labels: PracticeTrueFalseLabels
  let continuesSet: Bool
  @Environment(\.practiceHooks) private var hooks

  var body: some View {
    let snapshot = mistake.snapshot

    VStack(alignment: .leading, spacing: 12) {
      AccessibilityStack {
        Group {
          if let cause = causeLabel {
            Chip(Text(cause), systemImage: causeIcon, filled: true)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)

        Text(entryDate)
          .typeStyle(.data)
      }
      .foregroundStyle(.mutedForeground)

      if let set = try? snapshot.set.map({ try PracticeJSON.recode($0.value1) as PracticeItemSet })
      {
        ItemSetStimulusView(set: set, continued: continuesSet)
      }

      ItemSupportView(
        context: snapshot.context,
        image: try? snapshot.image.map { try PracticeJSON.recode($0.value1) },
        visual: try? snapshot.visual.map { try PracticeJSON.recode($0) }, isMuted: true)

      QuestionTitle(text: snapshot.question, isHeading: false)

      if let answer = TrueFalseWords.savedAnswer(
        snapshot.answer, format: snapshot.format, labels: labels)
      {
        MistakeAnswerRow(
          text: answer, isRight: false,
          isLiteral: Self.writtenAnswerFormats.contains(snapshot.format ?? ""))
      }

      if let correct = TrueFalseWords.savedAnswer(
        snapshot.correctAnswer, format: snapshot.format, labels: labels)
      {
        MistakeAnswerRow(text: correct, isRight: true, isLiteral: snapshot.format == "typed")
      }

      if let explanation = snapshot.explanation {
        LessonTextBlocks(explanation).typeStyle(.note).foregroundStyle(.mutedForeground)
      }

      actions
    }
    .padding(.vertical, 6)
  }

  @ViewBuilder
  private var actions: some View {
    let skillId = mistake.practiceAvailable ? mistake.skill?.id : nil

    ButtonRow(spacing: 12) {
      if let skillId {
        Button {
          hooks.navigate(.mistakePractice(.skill(skillId)))
        } label: {
          Text(
            "Practice this topic", tableName: "Practice",
            comment: "Practices only this topic's mistakes.")
        }
        .buttonStyle(.outline)
      }

      BusyButton(isBusy: lesson.mistakeId == mistake.id && lesson.request.isRunning) {
        lesson.open(mistake, practice: practice, hooks: hooks)
      } label: {
        Text(
          "Open the lesson", tableName: "Practice",
          comment: "Opens the lesson that teaches a mistake's idea.")
      }
      .buttonStyle(.ghost.onEdge(skillId == nil ? .leading : nil))
    }
    .controlSize(.small)
    if lesson.failed.contains(mistake.id) {
      FailureLine(
        message: LocalizedStringResource(
          "We couldn't open this step. Try again.", table: "Today",
          comment: "Under a step of the day, or a mission, that didn't open")
      )
      .typeStyle(.note)
    }
  }

  private var entryDate: String {
    let date = mistake.status == .fixed ? (mistake.fixedAt ?? mistake.createdAt) : mistake.createdAt
    return PlanDate.momentDay(date)
  }

  private var causeIcon: String {
    switch mistake.cause?.value1 {
    case .gap: "lightbulb"
    case .guess: "hand.raised"
    case .misread: "eye"
    case .time: "timer"
    case .trap: "exclamationmark.triangle"
    case .unrecognized, nil: "circle.dashed"
    }
  }

  /// Nil while nobody has sorted the mistake; the Fixed tab already says it's fixed.
  private var causeLabel: String? {
    switch mistake.cause?.value1 {
    case .gap:
      String(
        localized: "Didn't know it", table: "Practice",
        comment: "Label of a mistake's cause: the learner didn't know or misunderstood the idea.")
    case .misread:
      String(
        localized: "Misread", table: "Practice", comment: "Mistake cause: misread the question.")
    case .trap:
      String(
        localized: "Fell for a trap", table: "Practice",
        comment: "Mistake cause: fell for a trap answer.")
    case .time:
      String(
        localized: "Ran out of time", table: "Practice", comment: "Mistake cause: ran out of time.")
    case .guess:
      String(localized: "Guessed", table: "Practice", comment: "Mistake cause: guessed.")
    case .unrecognized, nil:
      nil
    }
  }
}

/// What the learner answered, or the right answer, after the fact: the answer option's result
/// look, locked (main's `AnswerPair`).
struct MistakeAnswerRow: View {
  let text: String
  let isRight: Bool
  /// Shows the text exactly as written, such as what the learner typed.
  let isLiteral: Bool

  var body: some View {
    AnswerOption(
      isPicked: !isRight,
      result: isRight ? .right : .wrong,
      text: isLiteral ? RichInline(text: AttributedString(text)) : LessonRichText.typeset(text),
      action: nil
    )
    .accessibilityValue(
      isRight
        ? Text(verbatim: "")
        : Text(
          "Your answer", tableName: "Practice",
          comment: "VoiceOver value of the learner's wrong answer shown after the fact."))
  }
}

private struct LoadsPattern: ViewModifier {
  let pattern: Resource<NoticedPattern>?

  func body(content: Content) -> some View {
    if let pattern {
      content.loads(pattern, refreshable: false)
    } else {
      content
    }
  }
}

private struct PatternRow: View {
  let pattern: NoticedPattern
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      Label {
        VStack(alignment: .leading, spacing: 2) {
          Text(
            pattern.isTypos
              ? LocalizedStringResource(
                "Just typos", table: "Practice",
                comment: "Title when recent mistakes were only typos.")
              : LocalizedStringResource(
                "We noticed a pattern", table: "Practice",
                comment: "Eyebrow over a noticed mistake pattern.")
          )
          .foregroundStyle(.primary)

          Text(
            pattern.isTypos
              ? String(
                localized: "Your recent mistakes were typos, not a rule to learn.",
                table: "Practice")
              : pattern.title
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      } icon: {
        Image(systemName: pattern.isTypos ? "keyboard" : "sparkles")
          .foregroundStyle(pattern.isTypos ? Color.mutedForeground : Color.warning)
      }
    }
  }
}
