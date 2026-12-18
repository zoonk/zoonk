import SwiftUI

/// What the learner answered on the buddy's cards: a plan change by its id, a setting to apply by its
/// turn's. The conversation holds it above its turns, since a lazy row leaves as the learner scrolls.
@MainActor
@Observable
final class TutorPlanDecisions {
  enum Outcome: Equatable {
    case saved(PlanChangeDecision)
    case applied
    /// The plan moved on since the change, so its Undo was refused.
    case refused
    case failed
  }

  private var requests: [String: VisitRequest<Outcome>] = [:]

  subscript(id: String) -> VisitRequest<Outcome>? { requests[id] }

  func decide(
    _ decision: PlanChangeDecision, id: String,
    save: @escaping @MainActor (PlanChangeDecision) async -> MutationResult<Void>
  ) {
    run(id) {
      switch await save(decision) {
      case .done: .saved(decision)
      case .failed: .failed
      case .obsolete: nil
      }
    }
  }

  func apply(turnID: String, save: @escaping @MainActor () async -> Bool) {
    run(turnID) { await save() ? .applied : .failed }
  }

  /// A teaching change's Apply or Undo.
  func teach(id: String, save: @escaping @MainActor () async -> MutationResult<Bool>) {
    run(id) {
      switch await save() {
      case .done(true): .applied
      case .done(false): .refused
      case .failed: .failed
      case .obsolete: nil
      }
    }
  }

  private func run(_ id: String, _ work: @escaping @MainActor () async -> Outcome?) {
    guard requests[id]?.isRunning != true else { return }
    let request = VisitRequest<Outcome>()
    requests[id] = request
    request.run(work)
  }

  func leave() {
    for request in requests.values { request.leave() }
    requests = [:]
  }
}

/// Main's `TutorPlanChange`: the question, one consequence, "All changes" and the two answers;
/// once answered, what it did and Undo while the plan is still as the change left it.
struct TutorPlanChangeCard: View {
  @Environment(\.tutorPrimaryAction) private var primaryAction

  let change: Components.Schemas.PlanChange
  let lessonId: String?
  let decisions: TutorPlanDecisions
  /// Inside the change card that applies it: that card's surface and buttons stand for it.
  var isEmbedded = false
  let answer: @MainActor (PlanChangeDecision) async -> MutationResult<Void>

  private var isSaving: Bool { decisions[change.id]?.isRunning == true }
  private var outcome: TutorPlanDecisions.Outcome? { decisions[change.id]?.outcome }
  @AccessibilityFocusState private var isResultFocused: Bool

  private struct Facts: Decodable {
    struct OfficialDate: Decodable {
      let date: String
    }

    let deepen: TutorDeepen?
    let effect: PlanEffect?
    let officialDate: OfficialDate?
    let operations: [PlanChangeOperation]
  }

  var body: some View {
    let facts = try? PracticeJSON.recode(change, as: Facts.self)
    let words = PlanChangeWords.words(
      kind: change.kind, source: change.source, status: change.status.rawValue,
      operations: facts?.operations ?? [], reason: change.reason, effect: facts?.effect)
    // Accepted, and still proposed: its numbers moved, so it asks again with today's.
    let repriced = outcome == .saved(.applied) && change.status == .proposed

    let title = facts?.deepen?.topic ?? words.title
    let details = VStack(alignment: .leading, spacing: 12) {
      VStack(alignment: .leading, spacing: 4) {
        Text(title)
          .foregroundStyle(
            change.status == .replaced ? Color.mutedForeground : Color(.foreground)
          )
          .typeStyle(.body.weight(.semibold))
          .accessibilityValue(Text(statusLine ?? ""))
          .accessibilityFocused($isResultFocused)

        if facts?.deepen == nil {
          ForEach(words.why, id: \.self) { line in
            Text(line)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
        }
      }

      if change.status == .proposed {
        TutorMockTurnRows(
          turns: (facts?.operations ?? []).flatMap { operation in
            operation.kind == "addMockTurns" ? operation.turns ?? [] : []
          })

        if let deepen = facts?.deepen {
          let anchor = facts?.operations.first { $0.kind == "deepenTopic" }?.anchorLessonId
          TutorDeepenRows(
            deepen: deepen,
            sameLesson: anchor?.caseInsensitiveCompare(lessonId ?? "")
              == .orderedSame)
        }

        PlanEffectDiff(
          effect: facts?.effect, repriced: repriced, summary: facts?.deepen == nil, title: title)

        if let date = facts?.officialDate?.date {
          let target = facts?.operations.last { $0.kind == "setTargetDate" }?.targetDate
          let day = PlanDate.format(date, .sentence, today: PlanDate.today())
          Group {
            if let target, target > date {
              Text("That’s after the official exam date, \(day).", tableName: "Tutor")
            } else {
              Text("The official exam date is \(day).", tableName: "Tutor")
            }
          }
          .typeStyle(.note.weight(.medium))
        }
      } else if change.status == .applied {
        PlanEffectDiff(effect: facts?.effect, title: title)
      }

      if let status = statusLine {
        Text(status)
          .accessibilityHidden(true)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }

      if !isEmbedded {
        actions(overridesNotice: facts?.officialDate != nil)
      }

      if outcome == .failed {
        FailureLine(
          message: LocalizedStringResource(
            "That didn’t save. Try again.", table: "Tutor")
        )
        .typeStyle(.note)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)

    Group {
      if isEmbedded {
        details
      } else {
        GroupBox { details }
      }
    }
    .accessibilityElement(children: .contain)
    .onChange(of: outcome) { _, result in
      if case .saved = result { isResultFocused = true }
    }
  }

  @ViewBuilder
  private func actions(overridesNotice: Bool) -> some View {
    switch change.status {
    case .unrecognized: EmptyView()
    case .proposed:
      // "Change my plan" takes the room "Not now" leaves.
      HStack(spacing: 8) {
        if change.canApply {
          Button {
            decide(.applied)
          } label: {
            overridesNotice
              ? Text(
                "Use my date", tableName: "Tutor")
              : Text(
                "Change my plan", tableName: "Tutor")
          }
          .buttonStyle(primaryAction?.changeStyle ?? .mainAction)
          .buttonSizing(.flexible)
        }

        Button {
          decide(.declined)
        } label: {
          overridesNotice
            ? Text(
              "Keep official date", tableName: "Tutor",
              comment: "Declines a change and keeps the exam's official date")
            : Text(
              "Not now", tableName: "Tutor", comment: "Declines a plan change the buddy proposed")
        }
        .buttonStyle(.outline)
      }
      .disabled(isSaving)
    case .applied where change.canUndo:
      BusyButton(isBusy: isSaving, icon: .undo) {
        decide(.undone)
      } label: {
        Text("Undo", tableName: "Tutor", comment: "Undoes a plan change the learner applied")
      }
      .buttonStyle(.outline)
    case .applied, .declined, .undone, .replaced:
      EmptyView()
    }
  }

  private var statusLine: String? {
    switch change.status {
    case .unrecognized: nil
    case .applied:
      change.deepen == nil
        ? nil
        : String(localized: "Your plan changed.", table: "Plan", comment: "A plan change, applied")
    case .declined:
      String(
        localized: "Your plan stays as it was.", table: "Tutor")
    case .undone:
      String(
        localized: "Undone. Your plan is back as it was.", table: "Tutor")
    case .replaced:
      String(localized: "A newer suggestion replaced this one.", table: "Tutor")
    case .proposed:
      nil
    }
  }

  private func decide(_ decision: PlanChangeDecision) {
    decisions.decide(decision, id: change.id, save: answer)
  }
}

struct TutorMemoryUpdate: View {
  let changes: [TutorMemoryChange]
  let turnID: String
  let conversation: TutorConversation

  var body: some View {
    MemoryUpdated(changes: Self.shown(changes), status: conversation.memoryUndos[turnID]) {
      Task { await conversation.undoMemory(of: turnID) }
    }
  }

  static func said(_ changes: [TutorMemoryChange]) -> String? {
    MemoryUpdated.said(shown(changes))
  }

  private static func shown(_ changes: [TutorMemoryChange]) -> [MemoryUpdated.Change] {
    changes.map { MemoryUpdated.Change(fact: $0.fact?.statement, previous: $0.previous?.statement) }
  }
}

/// A mission the learner just finished here, said in the chat's own line so the buddy's answer is
/// never covered: one of the day's, or a whole onboarding mission by its name.
struct TutorMissionMoment: View {
  let detail: String

  init(moment: Components.Schemas.StudyMissionMoment) {
    detail = Self.progress(moment)
  }

  init(finished mission: OnboardingMissions.MissionKey) {
    detail = String(localized: mission.name)
  }

  var body: some View {
    Label {
      VStack(alignment: .leading, spacing: 2) {
        Text(Self.title)
          .typeStyle(.body.weight(.semibold))
        Text(detail)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
    } icon: {
      Image(systemName: "checkmark.circle.fill")
        .foregroundStyle(.success)
    }
    .accessibilityElement(children: .combine)
  }

  static func said(_ moment: Components.Schemas.StudyMissionMoment) -> String {
    [title, progress(moment)].joinedSentences()
  }

  static func said(_ finished: [OnboardingMissions.MissionKey]) -> String? {
    finished.isEmpty
      ? nil : ([title] + finished.map { String(localized: $0.name) }).joinedSentences()
  }

  private static var title: String {
    String(
      localized: "Mission done", table: "Tutor",
      comment: "Asking the buddy completed one of the day's missions")
  }

  private static func progress(_ moment: Components.Schemas.StudyMissionMoment) -> String {
    let done = moment.missions.filter { $0.status == .done }.count

    return String(
      localized: "Today’s missions: \(done) of \(moment.missions.count)", table: "Tutor",
      locale: .appLanguage, comment: "The day's missions done, after asking the buddy")
  }
}

private struct TutorDeepen: Decodable {
  struct Incoming: Decodable, Hashable {
    enum Kind: String, Decodable {
      case redo, ready, new
    }

    let kind: Kind
    let title: String?
  }

  struct Donor: Decodable {
    struct Evidence: Decodable {
      let correct: Int?
      let total: Int?
    }

    let area: String
    let lessons: Int
    let evidence: Evidence
  }

  let topic: String
  let incoming: [Incoming]
  let donors: [Donor]
}

/// The full mock exams a change dates, one row each.
private struct TutorMockTurnRows: View {
  let turns: [PlanChangeOperation.MockTurn]

  var body: some View {
    if !turns.isEmpty {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(turns, id: \.self) { turn in
          if turn != turns.first { RowDivider() }

          HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
            KindMark(kind: .mock)
              .markColumn()
              .accessibilityLabel(Text(verbatim: LearnKind.mock.name))

            Text(
              verbatim: PlanDate.format(turn.from, .row, today: PlanDate.today(), weekday: true))

            if let day = turn.day {
              Spacer(minLength: 0)
              Text(verbatim: MockLabels.daySize(fullLength: true, day: day))
                .typeStyle(.meta)
                .foregroundStyle(.mutedForeground)
            }
          }
          .typeStyle(.body.weight(.medium))
          .padding(.vertical, 8)
          .accessibilityElement(children: .combine)
        }
      }
    }
  }
}

/// The lessons a deepening brings, by what they are, never by the day they come.
private struct TutorDeepenRows: View {
  let deepen: TutorDeepen
  let sameLesson: Bool

  var body: some View {
    let titled = deepen.incoming.filter { $0.kind != .new }
    let writing = deepen.incoming.count { $0.kind == .new }

    VStack(alignment: .leading, spacing: 0) {
      ForEach(titled.indices, id: \.self) { index in
        if index > 0 { RowDivider() }
        incoming(titled[index], count: 1)
      }

      if writing > 0 {
        if !titled.isEmpty { RowDivider() }
        incoming(.init(kind: .new, title: nil), count: writing)
      }

      if !deepen.donors.isEmpty {
        RowDivider().padding(.top, 8)

        ForEach(deepen.donors, id: \.area) { donor in
          if donor.area != deepen.donors.first?.area { RowDivider() }
          donorRow(donor)
        }
      }
    }
  }

  private func incoming(_ row: TutorDeepen.Incoming, count: Int) -> some View {
    let title =
      switch row.kind {
      case .redo where sameLesson || row.title == deepen.topic:
        Text("Redo this lesson", tableName: "Tutor")
      case .ready, .redo:
        Text(verbatim: row.title ?? "")
      case .new:
        Text("\(count) new lessons", tableName: "Tutor")
      }
    let marked =
      switch row.kind {
      case .redo: ("arrow.counterclockwise", Text("Redo", tableName: "Tutor"))
      case .ready: ("plus.circle", Text("Lesson added", tableName: "Tutor"))
      case .new: ("circle.dashed", Text("Lesson to be written", tableName: "Tutor"))
      }
    return rowLayout(symbol: marked.0, spoken: marked.1) {
      facts(title: title, emphasized: row.kind == .redo) {
        if row.kind == .new {
          Text("being prepared", tableName: "Tutor")
            .typeStyle(.meta)
        }
      }
    }
  }

  private func donorRow(_ donor: TutorDeepen.Donor) -> some View {
    let title = Text("\(donor.lessons) lessons from \(donor.area)", tableName: "Tutor")

    return rowLayout(symbol: "minus.circle", spoken: Text("Lessons removed", tableName: "Tutor")) {
      if let correct = donor.evidence.correct, let total = donor.evidence.total, total > 0 {
        facts(title: title) {
          Text("\(correct)/\(total) correct", tableName: "Tutor")
            .typeStyle(.data)
        }
        Meter(
          value: Double(correct), total: Double(total), fill: Color.mutedForeground.opacity(0.55)
        )
        .accessibilityHidden(true)
      } else {
        facts(title: title) {
          Text("lower priority", tableName: "Tutor")
            .typeStyle(.meta)
        }
      }
    }
  }

  private func facts(
    title: Text, emphasized: Bool = false, @ViewBuilder value: () -> some View
  ) -> some View {
    let words = title.typeStyle(emphasized ? .body.weight(.medium) : .body)
    let trailing = HStack(alignment: .firstTextBaseline, spacing: 4, content: value)
      .foregroundStyle(.mutedForeground)

    return ViewThatFits(in: .horizontal) {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        words.fixedSize()
        Spacer(minLength: 0)
        trailing.fixedSize()
      }
      VStack(alignment: .leading, spacing: 2) {
        words
        trailing
      }
    }
  }

  private func rowLayout(
    symbol: String, spoken: Text, @ViewBuilder content: () -> some View
  ) -> some View {
    HStack(alignment: .top, spacing: 12) {
      Image(systemName: symbol)
        .typeStyle(.rowTitle)
        .frame(width: MarkColumnMetrics.width)
        .accessibilityLabel(spoken)

      VStack(alignment: .leading, spacing: 6, content: content)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.vertical, 8)
    .accessibilityElement(children: .combine)
  }
}
