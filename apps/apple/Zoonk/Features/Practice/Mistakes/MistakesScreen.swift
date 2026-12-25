import SwiftUI

struct MistakesScreen: View {
  @Environment(PracticeStore.self) private var practice
  @Environment(\.practiceHooks) private var hooks
  @Environment(LearnerSummaryStore.self) private var summary
  @State private var lesson = NotebookLesson()
  /// Each list's next page, whose failure belongs to the list that asked.
  @State private var more: [MistakeListStatus: VisitRequest<APIError>] = [
    .open: VisitRequest(), .fixed: VisitRequest(), .unavailable: VisitRequest(),
  ]
  @State private var status = MistakeListStatus.open

  private var goalId: String? { summary.summary.value?.activeGoalID }

  var body: some View {
    let open = practice.mistakes(goalId: goalId, status: .open)
    let fixed = practice.mistakes(goalId: goalId, status: .fixed)
    let hasUnavailable = (open.value?.counts.unavailable ?? 0) > 0 || status == .unavailable

    PaneBeside(paneEdge: .trailing, primaryShare: 0.55) {
      ZoonkList {
        listTitle(fixed: true, counts: fixed.value?.counts)
        sections(fixed, status: .fixed)
      }
      .loads(fixed)
      .reportsMoreBelow()
    } content: { isBeside in
      let selection = isBeside && status == .fixed ? MistakeListStatus.open : status
      let shown = practice.mistakes(goalId: goalId, status: selection)

      ZoonkList {
        if isBeside && !hasUnavailable {
          listTitle(fixed: false, counts: open.value?.counts)
        }

        Section {
          PageHeader(title)
        }

        if let counts = open.value?.counts, counts.open + counts.fixed > 0 {
          Section {
            MistakesTally(fixed: counts.fixed, open: counts.open)
          }
        }

        if !isBeside || hasUnavailable {
          picker(
            selection: selection, includesFixed: !isBeside, includesUnavailable: hasUnavailable)
        }

        sections(shown, status: selection)
      }
      .loads(selection == .open ? [open] : [open, shown])
    }
    .bottomBar {
      if let availability = open.value?.availability, availability.resume || availability.ready > 0
      {
        Button {
          hooks.navigate(.mistakePractice(.notebook))
        } label: {
          if availability.resume {
            Text(
              "Continue practice", tableName: "Practice",
              comment: "Resume an unfinished round in the mistakes notebook.")
          } else {
            Text(
              "Practice \(availability.ready) mistakes", tableName: "Practice",
              comment:
                "Opens practice on the mistakes that are ready to fix, saying how many, such as “Practice 3 mistakes”."
            )
          }
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
    .barTitleAfterHero(
      String(
        localized: "Mistakes notebook", table: "Practice")
    )
    .environment(lesson)
    .onVisitEnd {
      lesson.leave()
      more.values.forEach { $0.leave() }
    }
  }

  @ViewBuilder
  private func sections(
    _ resource: Resource<Components.Schemas.MistakeList>, status: MistakeListStatus
  ) -> some View {
    if let more = more[status] {
      MistakeListSections(resource: resource, more: more, goalId: goalId, status: status)
    }
  }

  private var title: LocalizedStringResource {
    LocalizedStringResource(
      "Mistakes notebook", table: "Practice")
  }

  private func picker(
    selection: MistakeListStatus, includesFixed: Bool, includesUnavailable: Bool
  ) -> some View {
    Section {
      PageTabs {
        Picker(selection: Binding(get: { selection }, set: { status = $0 })) {
          Text("To fix", tableName: "Practice")
            .tag(MistakeListStatus.open)
          if includesFixed {
            Text(
              "Fixed", tableName: "Practice",
              comment: "[notebook-tab] Notebook list of fixed mistakes."
            )
            .tag(MistakeListStatus.fixed)
          }
          if includesUnavailable {
            Text(
              "Unavailable", tableName: "Practice",
              comment: "Notebook tab for questions that can no longer be practiced."
            ).tag(MistakeListStatus.unavailable)
          }
        } label: {
          Text(
            "Mistakes", tableName: "Practice")
        }
        .pickerStyle(.segmented)
      }
    }
  }

  private func listTitle(fixed: Bool, counts: Components.Schemas.MistakeList.CountsPayload?)
    -> some View
  {
    listName(fixed: fixed, counts: counts)
      .typeStyle(.body.weight(.semibold))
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
      Text("To fix", tableName: "Practice")
    case (true, let counts?):
      Text(
        "Fixed \(counts.fixed)", tableName: "Practice",
        comment: "Notebook list of fixed mistakes, with its count.")
    case (true, nil):
      Text(
        "Fixed", tableName: "Practice", comment: "[notebook-tab] Notebook list of fixed mistakes.")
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
/// mistake, the fixed ones first; past 24 the cells become one meter. Once none are left, the fixed
/// ones lead.
private struct MistakesTally: View {
  let fixed: Int
  let open: Int

  private var fixedCount: String {
    String(
      localized: "\(fixed) fixed", table: "Practice",
      comment:
        "Beside the mistakes notebook's readout: how many mistakes the learner already fixed, such as “1 fixed”."
    )
  }

  var body: some View {
    let total = fixed + open

    VStack(alignment: .leading, spacing: 12) {
      HStack(alignment: .lastTextBaseline, spacing: 12) {
        BigQuantity(
          open == 0
            ? fixedCount
            : String(
              localized: "\(open) to fix", table: "Practice",
              comment:
                "The mistakes notebook's readout: how many mistakes are left to fix, such as “3 to fix”."
            ))

        Spacer(minLength: 0)

        if open > 0 && fixed > 0 {
          Text(fixedCount)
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
  @State private var opened: [MistakeListStatus: Set<String>] = [:]

  let resource: Resource<Components.Schemas.MistakeList>
  let more: VisitRequest<APIError>
  let goalId: String?
  let status: MistakeListStatus

  var body: some View {
    if let list = resource.value {
      let labels = PracticeTrueFalseLabels(list.trueFalseLabels.value1)

      if status == .unavailable, !list.data.isEmpty {
        Section {
          Text(
            "These questions changed or were removed, so you no longer need to practice them.",
            tableName: "Practice",
            comment:
              "Why past mistakes are still readable in the notebook but no longer count toward practice."
          )
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }
      } else if list.data.isEmpty {
        Section {
          if status == .unavailable {
            Text(emptyText).foregroundStyle(.mutedForeground)
          } else {
            CollectionPreview(kind: status == .fixed ? .fixed : .toFix) { Text(emptyText) }
          }
        }
      }

      let groups = groups(list)
      let unfolded = unfolded(groups)

      Section {
        ForEach(groups, id: \.key) { group in
          FoldRow(isUnfolded: unfolded.contains(group.key)) {
            SectionTitle(Text(group.name)) {
              if status != .unavailable {
                MistakeDots(count: group.mistakes.count, fixed: status == .fixed)
              }
            }
          }

          if unfolded.wrappedValue.contains(group.key) {
            if let rule = group.rule {
              VStack(alignment: .leading, spacing: 12) {
                LessonTextBlocks(rule.rule)
                RuleContrast(
                  contrast: rule.contrast.map { .init(example: $0.example, label: $0.label) })
              }
              .padding(.vertical, 6)
            }

            ForEach(Array(group.mistakes.enumerated()), id: \.element.id) { position, mistake in
              MistakeEntryView(
                mistake: mistake, labels: labels,
                continuesSet: position > 0 && mistake.snapshot.set != nil
                  && group.mistakes[position - 1].snapshot.set?.value1.id
                    == mistake.snapshot.set?.value1.id
              )
            }
          }
        }
      }

      if list.pagination.hasMore {
        Section {
          if more.outcome != nil {
            FailureLine(
              message: LocalizedStringResource(
                "That didn’t load. Try again.", table: "Practice",
                comment: "The list's next page didn't load"))
          }

          BusyButton(isBusy: more.isRunning, isRow: true) {
            more.run { await loadMore() }
          } label: {
            Text(
              "Show more", tableName: "Practice",
              comment:
                "A button under a list that loads more of its rows.")
          }
        }
      }
    } else if case .failed(let error) = resource.state {
      PracticeLoadFailureView(error: error, inBar: false, reports: nil) {
        Task { await resource.refresh() }
      }
    } else {
      ProgressView().frame(maxWidth: .infinity)
    }
  }

  private func unfolded(_ groups: [MistakeGroup]) -> Binding<Set<String>> {
    Binding {
      opened[status] ?? Set(groups.prefix(1).map(\.key))
    } set: {
      opened[status] = $0
    }
  }

  private var emptyText: LocalizedStringResource {
    switch status {
    case .unavailable:
      LocalizedStringResource(
        "No unavailable questions.", table: "Practice",
        comment: "The selected notebook tab is now empty.")
    case .fixed:
      LocalizedStringResource(
        "Mistakes you fix in practice show up here.", table: "Practice")
    case .open:
      LocalizedStringResource(
        "Mistakes from your lessons and reviews show up here.",
        table: "Practice")
    }
  }

  private struct MistakeGroup {
    let key: String
    let name: String
    let mistakes: [Components.Schemas.Mistake]
    var rule: Components.Schemas.MistakeRule?
  }

  /// The rules several mistakes share, each over them, then the rest by skill.
  private func groups(_ list: Components.Schemas.MistakeList) -> [MistakeGroup] {
    let ruled = list.rules.map { rule in
      MistakeGroup(
        key: rule.id, name: rule.title,
        mistakes: list.data.filter { rule.mistakeIds.contains($0.id) }, rule: rule)
    }
    let shared = Set(list.rules.flatMap(\.mistakeIds))
    return ruled + skillGroups(list.data.filter { !shared.contains($0.id) })
  }

  /// Questions without a skill last.
  private func skillGroups(_ mistakes: [Components.Schemas.Mistake]) -> [MistakeGroup] {
    var order: [String] = []
    var bySkill: [String: [Components.Schemas.Mistake]] = [:]

    for mistake in mistakes {
      let key = mistake.skill?.id ?? "none"
      if bySkill[key] == nil { order.append(key) }
      bySkill[key, default: []].append(mistake)
    }

    return order.map { key in
      let mistakes = bySkill[key] ?? []
      return MistakeGroup(
        key: key,
        name: mistakes.first?.skill?.name
          ?? String(
            localized: "Other questions", table: "Practice"),
        mistakes: mistakes)
    }
  }

  /// A rule whose mistakes span two pages is one group.
  private static func joined(
    _ shown: [Components.Schemas.MistakeRule], _ next: [Components.Schemas.MistakeRule]
  ) -> [Components.Schemas.MistakeRule] {
    var rules = shown
    for rule in next {
      if let index = rules.firstIndex(where: { $0.id == rule.id }) {
        rules[index].mistakeIds += rule.mistakeIds
      } else {
        rules.append(rule)
      }
    }
    return rules
  }

  /// Appends the next page, unless the list was read again while the page loaded.
  private func loadMore() async -> APIError? {
    let resource = resource
    guard let cursor = resource.value?.pagination.nextCursor,
      let identity = session.authenticatedSession
    else { return nil }

    return await resource.addPage(expiring: identity) {
      try await practice.api.mistakes(
        token: identity.bearerToken, goalId: goalId, status: status, cursor: cursor)
    } append: { current, next in
      var merged = next
      merged.data = current.data + next.data
      merged.rules = MistakeListSections.joined(current.rules, next.rules)
      current = merged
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
        if let cause = mistake.cause?.value1, let label = cause.label {
          Chip(Text(label), systemImage: cause.symbol, filled: true)
            .frame(maxWidth: .infinity, alignment: .leading)
        }

        Text(entryDate)
          .typeStyle(.data)
      }
      .frame(maxWidth: .infinity, alignment: .trailing)
      .foregroundStyle(.mutedForeground)

      if let set = try? snapshot.set.map({ try PracticeJSON.recode($0.value1) as PracticeItemSet })
      {
        ItemSetStimulusView(set: set, continued: continuesSet)
      }

      ItemSupportView(
        context: snapshot.context,
        image: try? snapshot.image.map { try PracticeJSON.recode($0.value1) },
        visual: try? snapshot.visual.map { try PracticeJSON.recode($0) }, isMuted: true,
        style: .smallPassage)

      QuestionTitle(text: snapshot.question, isHeading: false)

      if mistake.status != .fixed,
        let answer = TrueFalseWords.savedAnswer(
          snapshot.answer, format: snapshot.format, labels: labels)
      {
        MistakeAnswerRow(
          text: answer, isRight: false,
          isLiteral: Self.writtenAnswerFormats.contains(snapshot.format ?? ""))
      }

      if let correct = TrueFalseWords.savedAnswer(
        snapshot.correctAnswer, format: snapshot.format, labels: labels), !correct.isEmpty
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
            "Practice this topic", tableName: "Practice")
        }
        .buttonStyle(.outline)
      }

      BusyButton(
        isBusy: lesson.mistakeId == mistake.id && lesson.request.isRunning, icon: .lesson
      ) {
        lesson.open(mistake, practice: practice, hooks: hooks)
      } label: {
        Text(
          "Open the lesson", tableName: "Practice")
      }
      .buttonStyle(.outline)
    }
    .controlSize(.small)
    if lesson.failed.contains(mistake.id) {
      FailureLine(
        message: LocalizedStringResource(
          "We couldn’t open this step. Try again.", table: "Today",
          comment: "Under a step of the day, or a mission, that didn't open")
      )
      .typeStyle(.note)
    }
  }

  private var entryDate: String {
    let date = mistake.status == .fixed ? (mistake.fixedAt ?? mistake.createdAt) : mistake.createdAt
    return PlanDate.moment(date)
  }
}

/// What the learner answered, or the right answer, after the fact: the answer option's result
/// look, locked (main's `AnswerPair`).
struct MistakeAnswerRow: View {
  let answer: RichInline
  let isRight: Bool

  init(answer: RichInline, isRight: Bool) {
    self.answer = answer
    self.isRight = isRight
  }

  init(text: String, isRight: Bool, isLiteral: Bool) {
    self.init(
      answer: isLiteral ? RichInline(text: AttributedString(text)) : LessonRichText.typeset(text),
      isRight: isRight)
  }

  var body: some View {
    AnswerOption(
      isPicked: !isRight,
      result: isRight ? .right : .wrong,
      text: answer,
      action: nil
    )
    .accessibilityValue(Text("Your answer", tableName: "Practice"), isEnabled: !isRight)
  }
}

extension Components.Schemas.MistakeCause {
  var symbol: String {
    switch self {
    case .gap: "lightbulb"
    case .guess: "hand.raised"
    case .misread: "eye"
    case .time: "timer"
    case .trap: "exclamationmark.triangle"
    case .unrecognized: "circle.dashed"
    }
  }

  var label: String? {
    switch self {
    case .gap:
      String(
        localized: "Didn’t know it", table: "Practice",
        comment:
          "Why the learner got a question wrong: they didn't know the content yet. Not missing course content."
      )
    case .misread:
      String(
        localized: "Misread", table: "Practice",
        comment:
          "Why the learner got a question wrong: they misread the question.")
    case .trap:
      String(
        localized: "Fell for a trap", table: "Practice",
        comment:
          "Why the learner got a question wrong, as a short tag on a mistake card: they fell for a trap in the question."
      )
    case .time:
      String(
        localized: "Ran out of time", table: "Practice",
        comment:
          "Why the learner got a question wrong, as a short tag on a mistake card: they ran out of time."
      )
    case .guess:
      String(
        localized: "Guessed", table: "Practice",
        comment:
          "Why the learner got a question wrong, as a short tag on a mistake card: they guessed.")
    case .unrecognized:
      nil
    }
  }
}
