import SwiftUI

/// What the learner opened and chose on a result. Kept above its pages, so folding or unfolding
/// iPhone Duo keeps it.
private struct MockResultChoices {
  var showsDetails = false
  var opened: Set<String> = []
  var openedByEssay: [MockEssay.ID: Set<String>] = [:]
  var plan = MockPlanAnswers()
  /// The question to review at the top of its list where the learner last left it, nil at the
  /// list's start: either layout opens the list there.
  var reviewPlace: String?
}

/// The questions to review, and the header over them, on one list's screen.
@Observable
private final class ReviewRows {
  var shown: Set<String> = []

  func update(_ id: String, isShown: Bool) {
    if isShown {
      shown.insert(id)
    } else {
      shown.remove(id)
    }
  }
}

extension EnvironmentValues {
  @Entry fileprivate var reviewRows: ReviewRows?
}

private let reviewHeader = "questions-to-review"

/// The list holding the questions to review, which folding makes again: it opens where the
/// learner left them. The place settles once its rows stop moving, since a `List` reports no
/// scroll phases; a list taken away by a fold settles nothing, as its task ends with it.
private struct ReviewList<Content: View>: View {
  let review: [MockReviewItem]
  @Binding var place: String?
  @ViewBuilder let content: Content

  @State private var rows = ReviewRows()

  var body: some View {
    let shown = rows.shown
    let top = shown.contains(reviewHeader) ? nil : review.first { shown.contains($0.id) }?.id

    ScrollViewReader { proxy in
      ZoonkList {
        content
      }
      .environment(\.reviewRows, rows)
      // At its first size, and again as unfolding resizes it, which scrolls it away.
      .onGeometryChange(for: CGSize.self) {
        $0.size
      } action: { _ in
        if let place {
          proxy.scrollTo(place, anchor: .top)
        }
      }
      .task(id: top) {
        try? await Task.sleep(for: .milliseconds(300))

        if !Task.isCancelled {
          place = top
        }
      }
    }
  }
}

/// Main's `ScoreStep`: the score and what it's made of; on a phone the questions to review follow
/// them, and where the steps have a pane beside them, that pane holds the questions instead.
private struct MockScoreStep<Score: View, Review: View>: View {
  let items: [MockReviewItem]
  @Binding var place: String?
  @ViewBuilder let score: Score
  @ViewBuilder let review: Review

  @Environment(\.isPaneSplit) private var isSplit

  init(
    review items: [MockReviewItem], place: Binding<String?>, @ViewBuilder score: () -> Score,
    @ViewBuilder review: () -> Review
  ) {
    self.items = items
    _place = place
    self.score = score()
    self.review = review()
  }

  var body: some View {
    ReviewList(review: items, place: $place) {
      score

      if !isSplit {
        review
      }
    }
  }
}

struct MockResultView: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.dismiss) private var dismiss
  @State private var choices = MockResultChoices()
  let run: MockRun
  let view: MockView

  /// A task's own result opens over the mock's, as main's link does, so its buddy can open over it.
  private func openTask(_ task: MockSpeaking.Task) {
    router.open(.conversation(conversationId: task.conversationId))
  }

  /// Main's steps, then what the mock earned, one screen each; the way on is the last screen's.
  /// The score is final at once, while what it earned arrives a moment later: its dots count only
  /// the report's steps, and Continue waits for what follows it.
  var body: some View {
    ResultStory(earned: view.earned(finishing: run.onboardingMissions)) { page in
      ResultSteps(
        page: page, steps: steps, ask: .mock(blockId: view.blockId), aside: aside,
        countsEarned: false, waits: view.settling, leave: { dismiss() },
        quietFinal: { AnyView(quietActions($0)) }
      ) {
        actions
      }
      .announcesStatus(gradesEssays ? MockEssaySections.grading : nil)
      .navigationTitle(MockLabels.title(number: view.number))
      .toolbar {
        if hasDetails {
          ToolbarItem(placement: .topBarTrailing) {
            Button {
              choices.showsDetails = true
            } label: {
              Text("Details", tableName: "Mock")
            }
          }
        }
      }
      .sheet(isPresented: $choices.showsDetails) { details }
    } wayOn: {
      storyActions
    }
  }

  /// Main's `getResultSteps`: the score with what supports it, each essay, the speaking paper, then
  /// the plan, which sits beside the steps where there are two panes. On a phone the score's step
  /// also holds the questions to review.
  private var steps: [ResultStep] {
    var steps: [ResultStep] = []

    if showsScore {
      steps.append(
        ResultStep(id: "score", layout: .page) {
          MockScoreStep(review: view.review, place: $choices.reviewPlace) {
            scoreSections
            diagnosisSections
          } review: {
            reviewSections
          }
        })
    }

    for essay in view.essays {
      steps.append(essayStep(essay))
    }

    if let speaking = view.speaking {
      steps.append(
        ResultStep(id: "speaking") {
          MockSpeakingSection(paper: speaking, open: openTask)
        })
    }

    if hasPlanStep {
      steps.append(
        ResultStep(
          id: "plan", beside: true,
          finalAction: choices.plan.isAsking(view.adapt)
            ? AnyView(
              MockPlanAnswerButtons(
                run: run, inBar: true, settling: view.settling, answers: $choices.plan))
            : nil
        ) {
          planSections(answersInBar: true)
        })
    }

    return steps
  }

  /// Main's aside beside the steps: the questions to review, then the preparation and the plan.
  /// It's there from the start for a mock of a goal, so the report never moves aside as it settles,
  /// and the preparation's place holds still until its readout comes in.
  private var aside: AnyView? {
    let review = showsScore && !view.review.isEmpty
    guard review || hasPlanStep else { return nil }

    return AnyView(
      ReviewList(review: view.review, place: $choices.reviewPlace) {
        if review {
          reviewSections
        }

        planSections(answersInBar: false)
      })
  }

  /// A mock of a goal has a plan step from the start, so the steps never grow while it settles.
  private var hasPlanStep: Bool {
    view.goalId != nil || hasPlanChange
  }

  private var hasPlanChange: Bool {
    view.result?.preparation?.hasMoved == true
      || view.adapt != nil || !(view.result?.movedTopics?.isEmpty ?? true)
  }

  /// One step per written answer, which never moves when a late grade fills it. A graded answer's
  /// step is the first screen of its walk under the question's name; "See feedback" opens the rest
  /// of the walk inside it, and the mock's own way on stays beside that (main's `useEssayItems`).
  private func essayStep(_ essay: MockEssay) -> ResultStep {
    let id = "essay-\(essay.itemId)"

    guard let grade = essay.grade else {
      let pending = essay.status == .pending && run.essayGrading != .grading
      return ResultStep(
        id: id, layout: .page,
        skipLabel: pending
          ? LocalizedStringResource("Skip", table: "Essay", comment: "Goes on without rewriting")
          : nil
      ) {
        ZoonkList {
          MockEssaySections(run: run, essay: essay)
        }
      }
    }

    let walk = WritingWalk(
      grade: grade, prompt: essay.writing, text: essay.text ?? "",
      question: WritingQuestion(context: essay.context, text: essay.question),
      goalId: view.goalId, itemId: essay.itemId, reported: .mockResult,
      opened: openedRows(of: essay))
    let screens = walk.screens
    let first = screens.first ?? .everything
    let rest = Array(screens.dropFirst())
    let last = rest.last.map { "\(id)/\($0.rawValue)" }

    return ResultStep(
      id: id, layout: .page,
      inner: rest.isEmpty
        ? nil
        : .init(
          label: LocalizedStringResource(
            "See feedback", table: "Mock",
            comment: "Opens the feedback on one written answer of a mock exam, one part at a time."),
          steps: walk.steps(rest, prefix: "\(id)/"))
    ) {
      walk.page(first, lead: AnyView(MockEssayLead(essay: essay)), allFeedback: last)
    }
  }

  private var gradesEssays: Bool {
    run.essayGrading == .grading && view.essays.contains { $0.status == .pending }
  }

  private func openedRows(of essay: MockEssay) -> Binding<Set<String>> {
    Binding {
      choices.openedByEssay[essay.id] ?? []
    } set: {
      choices.openedByEssay[essay.id] = $0
    }
  }

  private var showsScore: Bool {
    guard let result = view.result else { return false }

    return result.total > 0 || (view.essays.isEmpty && view.speaking == nil)
  }

  @ViewBuilder
  private var scoreSections: some View {
    if let result = view.result, showsScore {
      MockScoreSections(view: view, result: result, part: .score)
    }
  }

  /// How the answers went, then the areas.
  @ViewBuilder
  private var diagnosisSections: some View {
    if let result = view.result {
      MockAnswersSection(result: result)

      if result.areas.count > 1 {
        MockAreaSection(
          result: result, inPoints: view.scoreNotes.counts != .rightAnswers, opened: $choices.opened
        )
      } else if result.topics.count > 1 {
        Section {
          MockTopicRows(
            topics: result.topics, inPoints: view.scoreNotes.counts != .rightAnswers,
            opened: $choices.opened.contains("topics"))
        } header: {
          SectionTitle(Text("By topic", tableName: "Mock", comment: "Each topic's result"))
        }
      }
    }
  }

  /// Main's `Details` holds something only then; a mock with nothing behind its number has no way in.
  private var hasDetails: Bool {
    guard let result = view.result else { return false }

    return result.points?.hasTests == true || view.passMarks != nil
      || view.scoreNotes.scale?.passScore != nil
      || MockInsightsSection(result: result).hasInsights
      || MockScoreSections(view: view, result: result, part: .details).hasScoreNote
      || MockNotesSection(view: view).hasNotes
  }

  /// Main's `Details` drawer: each test, what it takes to pass, what stood out and every caveat,
  /// said once.
  private var details: some View {
    DetailsSheet(
      title: Text("Details", tableName: "Mock", comment: "Title of a mock exam's details")
    ) {
      if let result = view.result {
        MockScoreSections(view: view, result: result, part: .details)
        MockInsightsSection(result: result)
      }

      MockNotesSection(view: view)
    }
  }

  @ViewBuilder
  /// Main's `MockPlanStep` on a phone: one step, titled by the preparation it measured, else the
  /// topics the plan moved, else the skip question under "Your plan". Beside the result, main's
  /// aside: the preparation on its own, then "Your plan" with the moved topics and the question.
  /// While the mock settles, the readout's place holds still with "Your preparation" in it, and the
  /// question is already there, its answers waiting until they can be pressed.
  private func planSections(answersInBar: Bool) -> some View {
    let moved = view.result?.movedTopics.flatMap { $0.isEmpty ? nil : $0 }
    let skip = view.adapt.map {
      MockSkipRows(
        run: run, adapt: $0, answersInBar: answersInBar, settling: view.settling,
        answers: $choices.plan)
    }
    let settling = view.settling
    // The plan's place is there for every mock of a goal, so it shows the preparation even unmoved.
    let preparation = view.result?.preparation

    if answersInBar {
      if settling || preparation != nil || moved != nil || skip != nil {
        Section {
          if settling {
            MockReadoutPending(title: MockPlanWords.preparationTitle)
          } else if let preparation {
            MockPreparationRow(preparation: preparation)
          }

          if let moved {
            MockMovedTopics(topics: moved, showsTitle: settling || preparation != nil)
          }

          skip
        } header: {
          if settling || preparation != nil {
            EmptyView()
          } else if moved != nil {
            SectionTitle(MockPlanWords.moved)
          } else {
            SectionTitle(MockPlanWords.plan)
          }
        }
      }
    } else {
      if settling || preparation != nil {
        Section {
          if settling {
            MockReadoutPending(title: MockPlanWords.preparationTitle, isTitled: true)
          } else if let preparation {
            MockPreparationRow(preparation: preparation)
          }
        } header: {
          SectionTitle(MockPlanWords.preparation)
            .accessibilityHidden(settling)
        }
      }

      if moved != nil || skip != nil {
        Section {
          if let moved {
            MockMovedTopics(topics: moved, showsTitle: true)
          }

          skip
        } header: {
          SectionTitle(MockPlanWords.plan)
        }
      }
    }
  }

  @ViewBuilder
  private var reviewSections: some View {
    if !view.review.isEmpty {
      MockReviewSection(
        items: view.review, labels: view.trueFalseLabels, sections: view.sections,
        opened: $choices.opened)
    }

  }

  /// The mock's way on drawn quiet and named `label`: "Skip" past an answer still waiting, or
  /// "Continue" beside an answer's "See feedback".
  @ViewBuilder
  private func quietActions(_ label: LocalizedStringResource) -> some View {
    Button {
      dismiss()
    } label: {
      Text(label)
    }.buttonStyle(.outline)
    if let mockId = view.mistakesToPractice {
      Button {
        router.open(.mistakePractice(.mock(mockId)))
      } label: {
        Text(
          LocalizedStringResource(
            "practiceMistakesAction", defaultValue: "Practice mistakes", table: "Practice",
            comment: "Opens practice on the mistakes that are ready to fix."))
      }.buttonStyle(.outline)
    }
  }

  @ViewBuilder
  private var actions: some View {
    secondaryAction
    mainAction
  }

  @ViewBuilder
  private var mainAction: some View {
    // With mistakes to fix, practicing this mock's is the way on and leaving the other one.
    if let mockId = view.mistakesToPractice {
      Button {
        router.open(.mistakePractice(.mock(mockId)))
      } label: {
        Text(
          LocalizedStringResource(
            "practiceMistakesAction", defaultValue: "Practice mistakes", table: "Practice",
            comment: "Opens practice on the mistakes that are ready to fix."))
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    } else {
      Button {
        dismiss()
      } label: {
        Text("Continue", tableName: "Mock", comment: "Leaves a mock's result")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  /// The way on, on the story's last screen.
  @ViewBuilder
  private var storyActions: some View {
    if let mockId = view.mistakesToPractice {
      PracticeSecondaryButton(
        title: LocalizedStringResource(
          "Continue", table: "Mock", comment: "Leaves a mock's result"),
        icon: nil
      ) {
        dismiss()
      }

      PracticeMainButton(
        title: LocalizedStringResource(
          "practiceMistakesAction", defaultValue: "Practice mistakes", table: "Practice",
          comment: "Opens practice on the mistakes that are ready to fix.")
      ) {
        router.open(.mistakePractice(.mock(mockId)))
      }
    } else {
      PracticeMainButton(
        title: LocalizedStringResource(
          "Continue", table: "Mock", comment: "Leaves a mock's result")
      ) {
        dismiss()
      }
    }
  }

  @ViewBuilder
  private var secondaryAction: some View {
    if view.mistakesToPractice != nil {
      Button {
        dismiss()
      } label: {
        Text("Continue", tableName: "Mock", comment: "Leaves a mock's result")
      }
      .buttonStyle(.outline)
    }
  }
}

/// Main's `MockResultAnswers`: how the answers went as one meter, each part named with its count
/// under it.
private struct MockAnswersSection: View {
  let result: MockResult

  private struct Part: Identifiable {
    let id: Int
    let label: Text
    let count: Double
    /// Nil for a blank answer: its part is the meter's track and its dot a ring.
    let color: Color?
  }

  private var parts: [Part] {
    // A written test has no objective answers to count.
    guard let counts = result.answerCounts,
      counts.right + counts.wrong + Double(counts.partial + counts.blank) > 0
    else { return [] }

    return [
      Part(
        id: 0,
        label: Text(
          "right", tableName: "Mock",
          comment: "After a count of a mock exam's answers, like “22 right”."),
        count: counts.right, color: Color.success),
      Part(
        id: 1,
        label: Text(
          "wrong", tableName: "Mock",
          comment: "After a count of a mock exam's answers, like “9 wrong”."),
        count: counts.wrong, color: Color.destructive),
      Part(
        id: 2,
        label: Text(
          "partly right", tableName: "Mock",
          comment: "After a count of a mock exam's answers, like “2 partly right”."),
        count: Double(counts.partial), color: Color.mutedForeground),
      Part(
        id: 3,
        label: Text(
          "blank", tableName: "Mock",
          comment: "After a count of a mock exam's answers, like “3 blank”."),
        count: Double(counts.blank), color: nil),
    ]
    .filter { $0.id < 2 || $0.count > 0 }
  }

  private var blankCountsAsWrong: Bool { result.net == nil && result.blank > 0 }

  var body: some View {
    let parts = parts

    if !parts.isEmpty || blankCountsAsWrong {
      Section {
        if !parts.isEmpty {
          VStack(alignment: .leading, spacing: 8) {
            MeterParts(
              parts: parts.filter { $0.count > 0 }.map {
                MeterParts.Part(
                  weight: $0.count, fill: $0.color.map { MeterParts.Part.Fill.color($0) } ?? .track)
              }
            )
            .accessibilityHidden(true)

            FlowLayout(spacing: 20, rowSpacing: 4) {
              ForEach(parts) { part in
                HStack(spacing: 6) {
                  Circle()
                    .fill(part.color ?? Color.clear)
                    .strokeBorder(
                      part.color == nil ? Color.mutedForeground : Color.clear, lineWidth: 1
                    )
                    .frame(width: 8, height: 8)
                    .accessibilityHidden(true)
                  Text(part.count, format: .number.locale(.appLanguage))
                    .typeStyle(.note.monospaced())
                    .foregroundStyle(Color(.foreground))
                  part.label.foregroundStyle(.mutedForeground)
                }
                .typeStyle(.note)
                .accessibilityElement(children: .combine)
              }
            }
          }
          .padding(.vertical, 4)
          .layoutBlock(.graphic)
        }
      } header: {
        SectionTitle(Text("Answers", tableName: "Mock"))
      } footer: {
        if blankCountsAsWrong {
          SectionFooter {
            Text(
              "Blank answers count as wrong.", tableName: "Mock",
              comment: "Blank answers in a score")
          }
        }
      }
    }
  }
}

struct MockScoreSections: View {
  enum Part {
    /// The number and what it means, first on the page.
    case score
    /// Everything else, in Details.
    case details
  }

  let view: MockView
  let result: MockResult
  let part: Part

  var body: some View {
    switch part {
    case .score: scoreSection
    case .details: detailSections
    }
  }

  private var combined: String? {
    guard result.irt == nil, objective != nil, let total = view.scoreNotes.total else { return nil }
    if let scale = view.scoreNotes.scale, let score = scale.score {
      let value =
        scale.range.map { MockLabels.range(low: $0.low, high: $0.high) } ?? MockLabels.number(score)
      return MockLabels.points(value, of: scale.max)
    }
    return MockLabels.points(MockLabels.range(low: total.low, high: total.high), of: total.max)
  }

  private var scoreSection: some View {
    Section {
      VStack(alignment: .leading, spacing: 6) {
        if let irt = result.irt {
          BigQuantity(
            String(
              localized: "\(MockLabels.range(low: irt.low, high: irt.high)) estimated",
              table: "Mock",
              comment:
                "A mock exam's estimated score range, like “450–570 estimated”: the range large, the word small after it."
            ))

          let gain = result.points == nil && result.net == nil ? result.change : nil
          let previous = (gain ?? 0) > 0 ? result.previous : nil
          BandScale(
            low: irt.low, high: irt.high, min: irt.scale.min, max: irt.scale.max, size: .page,
            previous: previous
          )
          .padding(.top, 10)
          if let previous, let gain {
            let last = String(localized: "Your last mock exam", table: "Mock")
            HStack(spacing: 6) {
              Capsule().frame(width: 2, height: 12)
              Text(verbatim: "\(last) \(MockLabels.number(previous))")
              Text(verbatim: "+\(MockLabels.number(Double(gain)))").foregroundStyle(.success)
            }
            .typeStyle(.note)
            .accessibilityElement(children: .combine)
          }
          DisclosureGroup {
            Text(
              "The estimate uses the difficulty of the questions you answered. Getting them all right can still leave room for a higher score on a harder test.",
              tableName: "Mock",
              comment: "Why all correct answers may still score below the top of the scale"
            )
            .typeStyle(.note)
          } label: {
            let how = String(localized: "How the score works", table: "Exam")
            Text(verbatim: [view.examName, how].compactMap { $0 }.joined(separator: " · "))
          }
          if let objective {
            Text(objective).typeStyle(.note).foregroundStyle(.mutedForeground)
          }
        } else if let combined {
          Text(combined).typeStyle(.momentReadout)
          FactSegments(
            [
              String(localized: "The full exam", table: "Mock"),
              String(localized: "Estimated score", table: "Plan"),
              view.scoreNotes.scale?.score == nil && view.scoreNotes.counts == .rawPoints
                ? score.label : nil,
            ].compactMap(\.self)
          )
          .typeStyle(.note).foregroundStyle(.mutedForeground)
        } else {
          Text(score.value)
            .typeStyle(.momentReadout)
          if objective != nil, score.minimum != nil, let points = result.points {
            MockObjectiveMeter(earned: points.earned, max: points.asked, minimum: points.minimum)
          }
          FactSegments([objective, score.label, score.minimum].compactMap(\.self))
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
        if combined == nil, let scale = view.scoreNotes.scale, let converted = scale.score {
          let shown =
            scale.range.map { MockLabels.range(low: $0.low, high: $0.high) }
            ?? MockLabels.number(converted)
          ViewThatFits(in: .horizontal) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
              estimate(shown, max: scale.max)
            }
            VStack(alignment: .leading, spacing: 4) {
              estimate(shown, max: scale.max)
            }
          }
          .accessibilityElement(children: .combine)
        }
        if let gain {
          Label {
            Text(gain)
          } icon: {
            Image(systemName: "chart.line.uptrend.xyaxis")
          }
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
        }

        if let verdict {
          Text(verdict)
            .typeStyle(.reading.weight(.medium))
            .foregroundStyle(Color(.foreground))
            .padding(.top, 18)
        }
      }
      .padding(.vertical, 4)
      .layoutBlock(.readout)
      .accessibilityElement(children: .combine)
      if let points = result.points, let written = points.written, !written.isEmpty {
        if combined != nil, view.scoreNotes.counts == .rawPoints {
          SectionTitle(Text("Raw points", tableName: "Mock"))
        }
        MockTestRows(
          points: points,
          tests: combined == nil
            ? points.tests.filter { $0.name != nil && $0.met == false } : points.tests,
          written: written, summary: true)
      }
    }
  }

  @ViewBuilder
  private func estimate(_ value: String, max: Double) -> some View {
    Text("Estimated score", tableName: "Plan")
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
    Text(MockLabels.points(value, of: max))
      .typeStyle(.rowTitle)
      .monospacedDigit()
  }

  @ViewBuilder
  private var detailSections: some View {
    if let points = result.points, points.hasTests {
      MockPointsSection(
        points: points, total: view.scoreNotes.total, raw: view.scoreNotes.counts == .rawPoints)
    }

    if view.passMarks != nil || view.scoreNotes.scale?.passScore != nil {
      Section {
        if let scale = view.scoreNotes.scale, let pass = scale.passScore {
          Text(MockLabels.points(pass, of: scale.max))
            .fontWeight(.medium)
            .monospacedDigit()
        }
        ForEach(view.passMarks?.texts ?? [], id: \.self) { text in
          Text(text)
        }
      } header: {
        SectionTitle(Text("To pass", tableName: "Mock", comment: "Pass marks header"))
      }
    }

    if let note = scoreNote {
      Section {
        Text(note)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      } header: {
        SectionTitle(
          Text("About this mock exam", tableName: "Mock", comment: "Every caveat about a mock exam")
        )
      }
    }
  }

  var hasScoreNote: Bool { scoreNote != nil }

  /// Main's one sentence under the number: every minimum reached, or the subjects core names.
  /// A missed minimum's headline stands alone.
  private var verdict: String? {
    if let points = result.points {
      if let missed = points.tests.first(where: { $0.met == false }) {
        let name =
          missed.name
          ?? (points.parts.isEmpty
            ? String(localized: "Objective test", table: "Plan")
            : String(localized: "Objective tests together", table: "Mock"))
        return String(localized: "You need more points in \(name).", table: "Mock")
      }
      if points.written?.contains(where: { $0.standing == .below }) == true { return nil }
      if points.reachedEveryMinimum {
        return String(localized: "You reached every minimum in this mock exam.", table: "Mock")
      }
    }

    switch (view.verdict?.strongest, view.verdict?.weakest) {
    case (let best?, let worst?):
      return String(
        localized: "Strongest: \(best). Work on: \(worst).", table: "Mock",
        comment: "Under a mock exam's score: its best and worst subjects")
    case (let best?, nil):
      return String(
        localized: "Strongest: \(best).", table: "Mock",
        comment:
          "Under a mock exam's score when only its best subject is named: the words of the first half of “Strongest: {best}. Work on: {worst}.”"
      )
    case (nil, let worst?):
      return String(
        localized: "Work on: \(worst).", table: "Mock",
        comment:
          "Under a mock exam's score when only the subject to work on is named: the words of the second half of “Strongest: {best}. Work on: {worst}.”"
      )
    case (nil, nil):
      return nil
    }
  }

  private var objective: String? {
    guard let points = result.points, points.written?.isEmpty == false else { return nil }
    return points.parts.count > 1
      ? String(
        localized: "Objective tests together", table: "Mock",
        comment: "A mock result's row for the exam's objective tests counted together")
      : String(localized: "Objective test", table: "Plan")
  }

  /// A range leads on its own, so only the other scores take a line that names the number.
  /// `minimum` only beside a score in the points it's set in.
  private var score: (label: String, value: String, minimum: String?) {
    if let points = result.points, view.scoreNotes.counts != .rightAnswers {
      return (
        view.scoreNotes.counts == .rawPoints
          ? String(
            localized: "Raw points", table: "Mock",
            comment:
              "Caption under a mock exam's score, like 16 of 28, for an exam that converts these points to another scale afterward (ЕГЭ's primary points, a SAT raw score)."
          )
          : String(
            localized: "Points", table: "Mock", comment: "Label of a mock's score in points"),
        MockLabels.points(points.earned, of: points.asked),
        points.minimum?.line
      )
    }

    if let net = result.net {
      return (
        String(
          localized: "Score out of \(net.max)", table: "Mock", locale: .appLanguage,
          comment: "A net score's label"),
        MockLabels.number(net.net),
        nil
      )
    }

    return (
      String(localized: "Right answers", table: "Mock", comment: "[raw-count] A raw score's label"),
      String(
        localized: "\(MockLabels.number(result.correct)) of \(result.total)", table: "Mock",
        locale: .appLanguage, comment: "Right answers of the questions"),
      nil
    )
  }

  /// What the learner gained since their last mock exam; a lower score says nothing.
  private var gain: String? {
    // The change measures right answers, never points, so a points headline can't take it.
    guard result.irt == nil, let change = result.change, result.points == nil, change > 0 else {
      return nil
    }

    return String(
      localized: "+\(change) since the last one", table: "Mock",
      locale: .appLanguage, comment: "Score went up since the learner's previous mock exam")
  }

  private var scoreNote: String? {
    let notes = view.scoreNotes
    var lines: [String] = []

    if let scale = notes.scale {
      let min = MockLabels.number(scale.min)
      let max = MockLabels.number(scale.max)

      if let score = scale.score, scale.name != nil || scale.min != 0 {
        let shown =
          scale.range.map { MockLabels.range(low: $0.low, high: $0.high) }
          ?? MockLabels.number(score)
        lines.append(
          scale.name.map {
            String(
              localized:
                "About \(shown) on the \($0) scale, from \(min) to \(max).",
              table: "Mock", comment: "The mock's score on the exam's named scale")
          }
            ?? String(
              localized:
                "About \(shown) on the exam’s scale, from \(min) to \(max).",
              table: "Mock", comment: "The mock's score on the exam's scale"))
      } else if scale.score == nil {
        lines.append(
          scale.name.map {
            String(
              localized: "The real exam scores on the \($0) scale, from \(min) to \(max).",
              table: "Mock", comment: "The exam's named scale")
          }
            ?? String(
              localized: "The real exam scores from \(min) to \(max).", table: "Mock",
              comment: "The exam's scale"))
      }
    }

    if let rule = notes.noticeScoring {
      lines.append(
        String(
          localized: "How the real exam scores it: \(rule)", table: "Mock",
          comment: "The notice's scoring rule"))
    }

    if notes.relative {
      lines.append(
        String(
          localized: "The real exam ranks you against the other candidates.",
          table: "Mock", comment: "A relative exam score"))
    }

    if notes.noticeScoring != nil || notes.relative
      || (notes.total == nil && notes.scale.map({ $0.score == nil }) == true)
    {
      lines.append(countsLine(notes.counts))
    }

    return lines.isEmpty ? nil : lines.joinedSentences()
  }

  private func countsLine(_ counts: MockScoreNotes.Counts) -> String {
    switch counts {
    case .points:
      String(localized: "This mock exam shows your points.", table: "Mock")
    case .rawPoints:
      String(
        localized: "This mock exam shows your raw points, before the real exam converts them.",
        table: "Mock")
    case .rightAnswers:
      String(localized: "This mock exam shows how many you got right.", table: "Mock")
    }
  }
}

/// Main's `MockResultBreakdown`: each subject's dot, where its range sits on its scale and the
/// range, the widest first since that's the one the estimate is least sure of.
private struct MockAreaSection: View {
  let result: MockResult
  /// Rows count points where the headline does, so they add up to it.
  let inPoints: Bool
  @Binding var opened: Set<String>

  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .footnote) private var bandWidth = 80.0
  @ScaledMetric(relativeTo: .footnote) private var figureWidth = 64.0

  var body: some View {
    Section {
      ForEach(result.areas.sorted { width($0) > width($1) }, id: \.name) { area in
        let topics = result.topics.filter { $0.area == area.name }
        if topics.isEmpty {
          row(area)
        } else {
          DisclosureGroup(isExpanded: $opened.contains("area:\(area.name)")) {
            MockTopicRows(
              topics: topics, inPoints: inPoints, opened: $opened.contains("topics:\(area.name)"))
          } label: {
            row(area)
          }
        }
      }
    } header: {
      SectionTitle(Text("By subject", tableName: "Mock", comment: "Each subject's result"))
    }
  }

  private func width(_ area: MockResult.Area) -> Double {
    area.score.map { $0.high - $0.low } ?? 0
  }

  /// Stacked at accessibility sizes: the name and the figure, then the band across the row.
  @ViewBuilder
  private func row(_ area: MockResult.Area) -> some View {
    let label = Text(area.name).layoutPart(.label, text: Text(area.name))

    Group {
      if isStacked {
        VStack(alignment: .leading, spacing: 8) {
          label

          figure(area)

          if let score = area.score {
            BandScale(
              low: score.low, high: score.high, min: score.scale.min, max: score.scale.max)
          }
        }
      } else {
        HStack(spacing: 12) {
          label
            .frame(maxWidth: .infinity, alignment: .leading)

          if let score = area.score {
            BandScale(
              low: score.low, high: score.high, min: score.scale.min, max: score.scale.max
            )
            .frame(width: bandWidth)
          }

          figure(area)
            .frame(minWidth: figureWidth, alignment: .trailing)
        }
      }
    }
    .typeStyle(.rowTitle)
    .layoutStacks(isStacked)
    .layoutRow(.listGroup)
    .accessibilityElement(children: .combine)
  }

  private func figure(_ area: MockResult.Area) -> some View {
    let amount: Text = {
      if let score = area.score {
        return Text(MockLabels.range(low: score.low, high: score.high))
      }

      if inPoints, let points = area.points {
        return Text(MockLabels.points(points.earned, of: points.asked))
      }

      return Text(
        "\(MockLabels.number(area.correct)) of \(area.total)", tableName: "Mock",
        comment: "An area's right answers")
    }()

    return
      amount
      .layoutPart(.value, text: amount)
      .typeStyle(.data)
      .foregroundStyle(Color(.foreground))
      .fixedSize()
  }
}

/// The weakest topics first; past the first five, the rest open on a tap.
private struct MockTopicRows: View {
  private static let shown = 5

  let topics: [MockResult.Topic]
  let inPoints: Bool
  @Binding var opened: Bool

  var body: some View {
    let sorted = topics.sorted { first, second in
      let firstShare = Double(first.correct) / Double(max(first.total, 1))
      let secondShare = Double(second.correct) / Double(max(second.total, 1))
      return firstShare == secondShare ? first.total > second.total : firstShare < secondShare
    }
    let rest = sorted.dropFirst(Self.shown)

    ForEach(sorted.prefix(Self.shown)) { topic in
      row(topic)
    }

    if !rest.isEmpty {
      DisclosureGroup(isExpanded: $opened) {
        ForEach(rest) { topic in
          row(topic)
        }
      } label: {
        Text("\(rest.count) more topics", tableName: "Mock", comment: "More topics")
          .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func row(_ topic: MockResult.Topic) -> some View {
    LabeledContent {
      Group {
        if inPoints, let points = topic.points {
          Text(MockLabels.points(points.earned, of: points.asked))
        } else {
          Text(
            "\(topic.correct) of \(topic.total)", tableName: "Mock",
            comment: "A topic's right answers")
        }
      }
      .monospacedDigit()
    } label: {
      Text(topic.name)
    }
  }
}

private struct MockInsightsSection: View {
  let result: MockResult

  var body: some View {
    let slowest = slowestArea

    if hasInsights {
      Section {
        if slowest != nil || result.unansweredAtTimeout > 0 {
          NoteRow(
            Text("Timing", tableName: "Mock", comment: "Insight about pace"), systemImage: "timer"
          ) {
            if let slowest, let target = slowest.targetSecondsPerQuestion {
              Text(
                "\(Int(slowest.secondsPerQuestion.rounded())) seconds per \(slowest.name) question. Aim for \(Int(target.rounded())) or less.",
                tableName: "Mock",
                comment:
                  "A mock exam's result: the time spent on each question of its slowest subject.")
            }
            if result.unansweredAtTimeout > 0 {
              Text(
                "\(result.unansweredAtTimeout) questions were left when time ran out.",
                tableName: "Mock",
                comment: "A mock exam's result: its questions left unanswered when time ran out.")
            }
          }
        }

        if let coherence = incoherent {
          NoteRow(
            Text("Easy questions", tableName: "Mock", comment: "Insight about IRT coherence"),
            systemImage: "scalemass"
          ) {
            Text(
              "You missed \(coherence.easyWrong) easy questions. Review those first.",
              tableName: "Mock", comment: "IRT coherence: easy questions answered wrong")
          }
        }

        if let calibration = unsure {
          NoteRow(
            Text("Answers you weren’t sure of", tableName: "Mock"),
            systemImage: "bookmark"
          ) {
            Text(
              "Sure: \(calibration.sure.right) of \(calibration.sure.answered) right. Not sure: \(calibration.unsure.right) of \(calibration.unsure.answered) right.",
              tableName: "Mock")
            if calibration.advice == .blankUnsure {
              Text(
                "Leaving the ones you weren’t sure of blank would have added \(Int(calibration.blankingGain.rounded())) points.",
                tableName: "Mock")
            } else if calibration.advice == .keepAnswering {
              Text(
                "The answers you weren’t sure of still earned points, so keep answering them.",
                tableName: "Mock")
            }
          }
        }
      } header: {
        SectionTitle(
          Text("What stood out", tableName: "Mock", comment: "The mock's insights"))
      }
    }
  }

  var hasInsights: Bool {
    slowestArea != nil || result.unansweredAtTimeout > 0 || incoherent != nil || unsure != nil
  }

  private var slowestArea: MockResult.Area? {
    result.areas
      .filter { $0.targetSecondsPerQuestion != nil }
      .max {
        ($0.secondsPerQuestion - ($0.targetSecondsPerQuestion ?? 0))
          < ($1.secondsPerQuestion - ($1.targetSecondsPerQuestion ?? 0))
      }
      .flatMap { $0.secondsPerQuestion > ($0.targetSecondsPerQuestion ?? 0) ? $0 : nil }
  }

  private var incoherent: MockResult.Coherence? {
    result.coherence.flatMap { $0.isCoherent ? nil : $0 }
  }

  private var unsure: NetCalibration? {
    result.calibration.flatMap { $0.unsure.answered > 0 ? $0 : nil }
  }
}

/// Which written answer a step's walk is about, over its first screen.
private struct MockEssayLead: View {
  let essay: MockEssay

  var body: some View {
    let place = MockLabels.writtenPlace(essay.writing, area: essay.area)

    Section {
      if essay.unsure {
        FactSegments(facts: [.unsure])
          .typeStyle(.note)
      }
    } header: {
      SectionTitle(Text(verbatim: [place, essay.writing.title].joinedFacts()))
    }
    // The score reads with its question's name, as main's does.
    .sectionSpacing(0)
  }
}

/// A written answer with no grade yet: left blank, still grading, or waiting to be graded.
private struct MockEssaySections: View {
  static var grading: String {
    String(
      localized: "Grading it with the exam’s rubric. It can take up to 30 seconds.", table: "Mock",
      comment: "An essay is being graded")
  }

  let run: MockRun
  let essay: MockEssay

  var body: some View {
    let place = MockLabels.writtenPlace(essay.writing, area: essay.area)

    Section {
      VStack(alignment: .leading, spacing: 6) {
        Text(essay.writing.title)
          .typeStyle(.rowTitle)
        if essay.unsure {
          FactSegments(facts: [.unsure])
            .typeStyle(.note)
        }
        status
      }
    } header: {
      SectionTitle(Text(verbatim: place))
    }
  }

  @ViewBuilder
  private var status: some View {
    switch essay.status {
    case .blank:
      Text("You left it blank.", tableName: "Mock", comment: "A blank essay")
        .foregroundStyle(.mutedForeground)
    case .graded:
      EmptyView()
    case .pending:
      switch run.essayGrading {
      case .grading:
        Label {
          Text(Self.grading)
        } icon: {
          ProgressView()
        }
        .foregroundStyle(.mutedForeground)
      case .failed, .idle:
        if run.essayGrading == .failed {
          FailureLine(
            message: LocalizedStringResource(
              "That didn’t go through. Try again in a moment.", table: "Mock",
              comment: "Grading failed"))
        } else {
          Text("It hasn’t been graded yet.", tableName: "Mock", comment: "An ungraded essay")
            .foregroundStyle(.mutedForeground)
        }
        Button {
          run.start { await run.gradeEssays() }
        } label: {
          Text("Grade it", tableName: "Mock", comment: "Grades a mock's essays")
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(.mainAction)
        .controlSize(.large)
      }
    }
  }
}

private struct MockSpeakingSection: View {
  let paper: MockSpeaking
  let open: (MockSpeaking.Task) -> Void

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 6) {
        if let range = estimateRange {
          Text(range)
            .typeStyle(.momentReadout)
        } else {
          Text("No estimate", tableName: "Mock", comment: "A speaking paper's estimate")
            .typeStyle(.pageTitle)
        }
        Group {
          Text(estimateDetail)
          if paper.estimate.typed, paper.estimate.points != nil {
            Text(
              "We didn’t score pronunciation for tasks you answered only by typing.",
              tableName: "Mock", comment: "A speaking estimate with a typed task")
          }
          if let passRule {
            Text(passRule)
          }
        }
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
      .padding(.vertical, 4)

      ForEach(paper.tasks) { task in
        LabeledContent {
          if task.status == .completed {
            Button {
              open(task)
            } label: {
              Text("See feedback", tableName: "Mock", comment: "Opens a speaking task's result")
            }
            .buttonStyle(.outline)
          } else {
            Text("Not done", tableName: "Mock", comment: "A speaking task left undone")
          }
        } label: {
          Text(speakingTaskActivity(task.activity ?? "", officialName: task.name))
        }
      }
    } header: {
      SectionTitle(Text(paper.paper))
    }
  }

  private var estimateRange: String? {
    guard let points = paper.estimate.points else { return nil }

    if points.low == points.high {
      return number(points.low)
    }

    return String(
      localized: "\(number(points.low))–\(number(points.high))", table: "Mock",
      comment: "An estimated score range, low to high")
  }

  private func number(_ value: Double) -> String {
    value.formatted(.number.precision(.fractionLength(0...1)).locale(.appLanguage))
  }

  private var estimateDetail: String {
    if paper.estimate.points != nil {
      return String(
        localized: "Estimated score, from 0 to \(number(paper.estimate.total))", table: "Mock",
        comment: "Under a speaking paper's estimated score")
    }

    if paper.tasks.contains(where: { $0.status != .completed }) {
      return String(
        localized: "Not every task was done, so there’s no estimate for this paper.",
        table: "Mock", comment: "A speaking paper with tasks left undone")
    }

    if paper.estimate.typed {
      return String(
        localized:
          "We couldn’t score pronunciation or fluency from typed answers. Speak in every task to get an estimate.",
        table: "Mock", comment: "A speaking paper with a typed task")
    }

    return String(
      localized: "A task couldn’t be graded, so the speaking part has no estimate.", table: "Mock",
      comment: "A speaking paper with a task that couldn't be graded")
  }

  private var passRule: String? {
    switch paper.pass {
    case .group(let min, let of):
      String(
        localized:
          "The exam asks for at least \(MockLabels.number(min)) of \(MockLabels.number(of)) on this paper and listening together.",
        table: "Mock", comment: "A speaking paper's pass mark shared with listening")
    case .paper(let min):
      String(
        localized: "The exam asks for at least \(MockLabels.number(min)) on this paper.",
        table: "Mock", comment: "A speaking paper's own pass mark")
    case .floor(let min):
      String(
        localized:
          "Below \(MockLabels.number(min)) on this paper, the whole exam isn’t passed.",
        table: "Mock", comment: "A speaking paper's floor for the whole exam")
    case .none:
      nil
    }
  }
}

private enum MockPlanWords {
  static var preparationTitle: LocalizedStringResource {
    LocalizedStringResource(
      "Your preparation", table: "Mock", comment: "How preparation moved")
  }

  static var preparation: Text { Text(preparationTitle) }

  static var plan: Text {
    Text("Your plan", tableName: "Mock", comment: "What a mock changed in the plan")
  }

  static var moved: Text {
    Text(
      "What you missed now comes sooner", tableName: "Mock",
      comment:
        "On a mock exam's result: the plan moved the topics the learner missed earlier. The topics follow, one per line."
    )
  }
}

/// The topics the plan moved earlier when the mock finished, each on its own line; they ask nothing
/// of the learner. Their title is the step's own on a phone without a preparation readout.
private struct MockMovedTopics: View {
  let topics: [String]
  let showsTitle: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if showsTitle {
        MockPlanWords.moved.typeStyle(.body.weight(.semibold))
      }

      ForEach(Array(topics.prefix(3).enumerated()), id: \.offset) { _, topic in
        Text(verbatim: topic).foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .accessibilityElement(children: .combine)
  }
}

extension MockResult.Preparation {
  fileprivate var hasMoved: Bool { (after * 100).rounded() != (before * 100).rounded() }
}

/// A readout's place while its number is still being worked out: a line as tall as the readout, then
/// the meter's place, so nothing moves when they come in. The line says `title`, the step's
/// heading; under a section that already says it (`isTitled`), it's a muted bar. The shapes pulse
/// unless motion is reduced.
struct MockReadoutPending: View {
  let title: LocalizedStringResource
  var isTitled = false

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if isTitled {
        HStack(spacing: 0) {
          Text(verbatim: "0")
            .typeStyle(.momentReadout)
            .hidden()
            .frame(maxWidth: .infinity)
            .background { MediaPendingFill() }
            .clipShape(.rect(cornerRadius: Radius.md))

          Color.clear
            .frame(maxWidth: .infinity, maxHeight: 0)
        }
      } else {
        HStack(alignment: .lastTextBaseline, spacing: 0) {
          Text(verbatim: "0")
            .typeStyle(.momentReadout)
            .fixedSize()
            .hidden()
            .frame(width: 0, alignment: .leading)

          // The readout's own words, so the number arrives beside where they stand.
          BigQuantity(String(localized: title))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }

      MediaPendingFill()
        .frame(height: 8)
        .clipShape(.capsule)
    }
    .padding(.vertical, 4)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(title))
    .accessibilityBusy(true)
    .accessibilityAddTraits(.updatesFrequently)
    .modifier(PendingHeading(isHeading: !isTitled))
  }
}

/// On a phone the pending readout is the plan step's title, where VoiceOver starts the step.
private struct PendingHeading: ViewModifier {
  let isHeading: Bool

  func body(content: Content) -> some View {
    if isHeading {
      content.resultStepTitle()
    } else {
      content
    }
  }
}

private struct MockPreparationRow: View {
  let preparation: MockResult.Preparation

  var body: some View {

    VStack(alignment: .leading, spacing: 12) {
      let figure = BigQuantity(
        String(
          localized: "\(percent(preparation.after)) study progress", table: "Mock",
          comment: "Study progress after a mock exam, like “18% study progress”."))

      ViewThatFits(in: .horizontal) {
        HStack(alignment: .lastTextBaseline, spacing: 12) {
          if preparation.hasMoved { gain }
          figure
        }

        VStack(alignment: .leading, spacing: 4) {
          if preparation.hasMoved { gain }
          figure
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      GainMeter(
        before: min(preparation.before, preparation.after),
        gained: max(0, preparation.after - preparation.before))
    }
    .padding(.vertical, 4)
    .layoutBlock(.readout)
    .accessibilityElement(children: .combine)
  }

  private var gain: some View {
    Text(verbatim: "\(percent(preparation.before)) →")
      .accessibilityLabel(gainDescription)
      .typeStyle(.note)
      .monospacedDigit()
      .foregroundStyle(.mutedForeground)
  }

  private var gainDescription: Text {
    if preparation.after < preparation.before {
      Text(
        "Down from \(percent(preparation.before))", tableName: "Mock",
        comment: "Preparation went down from this percent")
    } else {
      Text(
        "Up from \(percent(preparation.before))", tableName: "Mock",
        comment: "Preparation went up from this percent")
    }
  }

  private func percent(_ share: Double) -> String {
    share.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))
  }
}

/// The learner's answer to skipping the lessons the mock showed they know.
private struct MockPlanAnswers {
  enum Answer: Equatable {
    case declined
    case failed
    case outcome(MockPlanOfferOutcome)
  }

  var answer: Answer?
  var applying = false

  /// Open until answered; a failed yes asks again.
  func isAsking(_ adapt: MockAdapt?) -> Bool {
    adapt != nil && (answer == nil || answer == .failed)
  }
}

/// The question's two answers: in the step on a wide screen, the bottom bar's on a phone (the no
/// outlined, the yes the main action), so the bar never offers a way on while a question is open.
/// While the mock settles, the plan can't change yet, so both show but can't be pressed.
private struct MockPlanAnswerButtons: View {
  @Environment(ExamStore.self) private var exam
  let run: MockRun
  let inBar: Bool
  let settling: Bool
  @Binding var answers: MockPlanAnswers

  var body: some View {
    // Beside the report the yes leads and the no is quieter; the bar keeps its main action last.
    if inBar {
      keep
      skip
    } else {
      skip
      keep
    }
  }

  private var keep: some View {
    Button {
      answers.answer = .declined
    } label: {
      Text("Keep them", tableName: "Mock", comment: "Keeps the known lessons")
    }
    .buttonStyle(inBar ? .outline : .ghost)
    .disabled(settling || answers.applying)
  }

  private var skip: some View {
    BusyButton(isBusy: answers.applying) {
      run.start { await apply() }
    } label: {
      Text("Skip them", tableName: "Mock", comment: "Takes the known lessons off the plan")
    }
    .modifier(MockPlanYesStyle(inBar: inBar))
    .disabled(settling)
  }

  private func apply() async {
    answers.applying = true
    defer { answers.applying = false }

    let blockId = run.mock.value?.blockId ?? ""
    let result = await exam.write(invalidating: [.goals, .learnerModel]) { api, token in
      try await api.skipKnownLessons(token: token, blockId: blockId)
    }

    switch result {
    case .done(let outcome): answers.answer = .outcome(outcome)
    case .failed: answers.answer = .failed
    case .obsolete: return
    }
  }
}

private struct MockPlanYesStyle: ViewModifier {
  let inBar: Bool

  func body(content: Content) -> some View {
    if inBar {
      content.buttonStyle(.mainAction).keyboardShortcut(.defaultAction)
    } else {
      content.buttonStyle(.outline)
    }
  }
}

/// The skip question, its answers and what they did, as rows of the plan's section.
private struct MockSkipRows: View {
  let run: MockRun
  let adapt: MockAdapt
  let answersInBar: Bool
  let settling: Bool
  @Binding var answers: MockPlanAnswers

  var body: some View {
    Group {
      if answers.isAsking(adapt) {
        let title = Text(
          "Skip \(adapt.skip.lessons) lessons you already know?", tableName: "Mock",
          comment: "Offer to take lessons the mock exam showed the learner knows off the plan"
        )

        title
          .typeStyle(.rowTitle.weight(.semibold))
          .accessibilityAddTraits(.isHeader)
          .layoutBlock(.heading, text: title)
          .listRowSeparator(.hidden)

        ForEach(adapt.skip.topics, id: \.self) { topic in
          ListRow(Text(topic)) {
            RowSymbol("minus")
              .foregroundStyle(Color.warning)
          }
        }

        if answers.answer == .failed {
          FailureLine(
            message: LocalizedStringResource(
              "That didn’t go through. Try again in a moment.", table: "Mock",
              comment: "Applying the plan change failed"))
        }

        if !answersInBar {
          ButtonRow {
            MockPlanAnswerButtons(
              run: run, inBar: false, settling: settling, answers: $answers)
          }
          .layoutCellControl("button")
          .listRowSeparator(.hidden)
        }
      }

      if let statusLine {
        Text(statusLine).foregroundStyle(.mutedForeground)
      }
    }
    .announcesStatus(statusLine)
  }

  /// After a yes, what changed; a no says the plan stays, since it saves nothing and the step would
  /// still read as an open question.
  private var statusLine: String? {
    switch answers.answer {
    case .declined:
      String(localized: "Your plan stays as it is.", table: "Mock")
    case .outcome(.applied(let skipped)):
      String(
        localized: "\(skipped) lessons skipped.", table: "Mock", locale: .appLanguage,
        comment: "Lessons skipped")
    case .outcome(.unchanged):
      String(
        localized: "Your plan didn’t need to change.", table: "Mock",
        comment: "A plan change the plan already had")
    case .failed, nil:
      nil
    }
  }
}

private struct MockReviewSection: View {
  @Environment(\.reviewRows) private var rows
  @Environment(\.stacksContent) private var isStacked

  let items: [MockReviewItem]
  let labels: PracticeTrueFalseLabels
  let sections: [MockSection]
  @Binding var opened: Set<String>

  var body: some View {
    Section {
      ForEach(items) { item in
        let expanded = $opened.contains("review:\(item.id)")

        DisclosureGroup(isExpanded: expanded) {
          VStack(alignment: .leading, spacing: 8) {
            FactSegments(facts: facts(item))
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
              .accessibilityHidden(true)
            if let set = item.set {
              ItemSetStimulusView(set: set)
            }
            if let context = item.context {
              LessonTextBlocks(context).typeStyle(.reading).foregroundStyle(.mutedForeground)
            }
            if item.outcome != .blank, item.outcome != .right,
              let answer = TrueFalseWords.savedAnswer(
                item.learnerAnswer, format: item.format, labels: labels)
            {
              MistakeAnswerRow(text: answer, isRight: false, isLiteral: item.format == "typed")
            }
            // A typed question can accept more than one answer, so a right one shows the
            // learner's own.
            if let correct = TrueFalseWords.savedAnswer(
              item.outcome == .right
                ? item.learnerAnswer ?? item.correctAnswer : item.correctAnswer,
              format: item.format, labels: labels)
            {
              MistakeAnswerRow(text: correct, isRight: true, isLiteral: item.format == "typed")
            }
            if let explanation = item.explanation {
              LessonTextBlocks(explanation).typeStyle(.reading)
            }
            if let citation = item.citation {
              CitationNote(citation: citation)
            }
          }
        } label: {
          // The mark says how it went at a glance; which question it was shows once it opens, and
          // VoiceOver hears it with the question.
          HStack(spacing: 12) {
            OutcomeMark(outcome: item.outcome)
              .layoutPart(.mark)
            LessonRichText(item.question)
              .lineLimit(expanded.wrappedValue ? nil : (isStacked ? 3 : 2))
              .multilineTextAlignment(.leading)
              .fixedSize(horizontal: false, vertical: true)
              .layoutPart(.label, text: Text(verbatim: LessonRichText.spoken(item.question)))
          }
          .layoutRow(.listGroup)
          .accessibilityElement(children: .combine)
          .accessibilityValue(
            Text(verbatim: facts(item).map { $0.spoken ?? $0.text }.joined(separator: ", ")))
        }
        .id(item.id)
        .onScrollVisibilityChange(threshold: 0.5) { rows?.update(item.id, isShown: $0) }
      }
    } header: {
      SectionTitle(
        Text("To review", tableName: "Mock", comment: "The mock's questions to review")
      ) {
        Text(items.count, format: .number)
      }
      .onScrollVisibilityChange(threshold: 0.5) { rows?.update(reviewHeader, isShown: $0) }
    }
  }

  private func facts(_ item: MockReviewItem) -> [FactSegments.Fact] {
    let outcome =
      switch item.outcome {
      case .blank:
        String(
          localized: "mockReviewBlank", defaultValue: "Blank", table: "Mock",
          comment:
            "How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
        )
      case .partial:
        String(
          localized: "mockReviewPartlyRight", defaultValue: "Partly right", table: "Mock",
          comment:
            "How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
        )
      case .right:
        String(
          localized: "mockReviewRight", defaultValue: "Right", table: "Mock",
          comment:
            "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
        )
      case .wrong:
        String(
          localized: "mockReviewWrong", defaultValue: "Wrong", table: "Mock",
          comment:
            "[answer-status] How the learner's answer to one question went, on its row in the mock exam's review list, like \"Question 3 · Biology · Right\"."
        )
      }

    let place =
      item.total.map { String(localized: MockLabels.questionPlace(number: item.number, total: $0)) }
      ?? String(
        localized: "Question \(item.number)", table: "Mock", locale: .appLanguage,
        comment: "A question by number")
    let section = item.section.flatMap { index in
      sections.count { $0.questions > 0 } > 1 ? sections.first { $0.index == index } : nil
    }
    return [place, section.map(MockLabels.sectionTitle) ?? item.area, outcome]
      .compactMap { $0.map { FactSegments.Fact(text: $0) } }
      + (item.unsure ? [.unsure] : [])
  }
}

/// How one question went, as main's review row marks it.
private struct OutcomeMark: View {
  let outcome: MockReviewItem.Outcome

  var body: some View {
    switch outcome {
    case .blank: RowSymbol("circle").foregroundStyle(.mutedForeground)
    case .partial: RowSymbol("circle.lefthalf.filled").foregroundStyle(.mutedForeground)
    case .right: RowSymbol("checkmark").foregroundStyle(Color.successText)
    case .wrong: RowSymbol("xmark").foregroundStyle(Color.destructiveText)
    }
  }
}

private struct MockNotesSection: View {
  let view: MockView

  var body: some View {
    let lines = view.leftOut.compactMap(MockLabels.leftOut)

    if hasNotes {
      Section {
      } footer: {
        SectionFooter {
          VStack(alignment: .leading, spacing: 4) {
            MockSizeNote(
              minutes: view.minutes, questions: view.questions,
              source: view.sizeSource)
            if let short { Text(short) }
            ForEach(lines, id: \.self) { Text($0) }
          }
        }
      }
    }
  }

  var hasNotes: Bool {
    !view.leftOut.compactMap(MockLabels.leftOut).isEmpty || short != nil
      || view.sizeSource.pastEdition != nil
      || view.sizeSource.questions != .notice || view.sizeSource.time != .notice
      || view.sizeSource.subjects == .even || view.sizeSource.formats == .even
  }

  private var short: String? {
    guard let examQuestions = view.examQuestions, examQuestions > view.questions else { return nil }
    return String(
      localized:
        "This mock exam had \(view.questions) of the exam’s \(examQuestions) questions.",
      table: "Mock", locale: .appLanguage,
      comment: "A mock that asked fewer questions than the exam")
  }
}
