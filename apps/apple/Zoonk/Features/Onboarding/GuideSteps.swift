import SwiftUI

typealias OnboardingGuide = Components.Schemas.OnboardingGuide

/// Main's `BuddySays`: the learner's buddy, its face beside one sentence, under a step's title. It
/// says why a required answer is needed, or what an optional one changes. Its face is as wide as
/// `GuideSteps`'s marks, so the steps under it line up with it.
struct BuddySays: View {
  static let face = 44.0
  static let spacing = 12.0

  let words: Text

  @Environment(LearnerSummaryStore.self) private var learner
  @ScaledMetric(relativeTo: .body) private var face = BuddySays.face

  var body: some View {
    HStack(alignment: .center, spacing: Self.spacing) {
      BuddyCharacter(
        look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face
      )
      .frame(width: face, height: face)
      .accessibilityHidden(true)

      words
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.top, 20)
  }
}

/// One row of the way to a goal's plan, the overview's, the wait's and lesson 1's end.
struct GuideStep: Identifiable {
  enum State {
    case done
    /// The one to do now: large, with its mark in a ring.
    case current
    /// Being written now: large, its ring filling.
    case working
    /// Put off by the learner.
    case later
    case todo
  }

  let id: String
  let state: State
  let symbol: String
  let title: Text
  var detail: Text?
  /// How far a `working` step is.
  var share = 0.0
}

/// Main's `GuideSteps`: the steps as marks on one line down the column, done ones checked and
/// quiet, the current one large.
struct GuideSteps: View {
  let steps: [GuideStep]

  @ScaledMetric(relativeTo: .body) private var mark = 28.0
  @ScaledMetric(relativeTo: .body) private var todoMark = 32.0
  @ScaledMetric(relativeTo: .body) private var bigMark = BuddySays.face

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(steps.enumerated()), id: \.element.id) { index, step in
        row(step, isFirst: index == 0, isLast: index == steps.count - 1)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func row(_ step: GuideStep, isFirst: Bool, isLast: Bool) -> some View {
    let isLarge = step.state == .current || step.state == .working

    return HStack(alignment: .center, spacing: BuddySays.spacing) {
      GuideStepMark(step: step, size: isLarge ? bigMark : step.state == .todo ? todoMark : mark)
        .frame(width: bigMark)

      VStack(alignment: .leading, spacing: 2) {
        step.title
          .typeStyle(isLarge ? .section : .rowTitle)
          .foregroundStyle(
            step.state == .done || step.state == .later ? .mutedForeground : Color(.foreground))

        if let detail = step.detail {
          detail
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(.vertical, isLarge ? 16 : 12)
    .background(alignment: .leading) {
      // The line joining the marks runs behind them, from the first to the last.
      Rectangle()
        .fill(Color.border)
        .frame(width: 1)
        .padding(.top, isFirst ? nil : 0)
        .frame(maxHeight: .infinity)
        .mask(
          VStack(spacing: 0) {
            Color.black.opacity(isFirst ? 0 : 1)
            Color.black.opacity(isLast ? 0 : 1)
          }
        )
        .frame(width: bigMark)
        .accessibilityHidden(true)
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(value(step.state))
  }

  private func value(_ state: GuideStep.State) -> Text {
    switch state {
    case .done:
      Text(
        LocalizedStringResource(
          "guideStepDone", defaultValue: "Done", table: "Onboarding",
          comment: "[completion-status] A step of the way to the plan that's done"))
    case .current, .working:
      Text("Now", tableName: "Onboarding", comment: "The step of the way to the plan to do now")
    case .later:
      Text(
        "Later", tableName: "Onboarding",
        comment: "[item-status] A step of the way to the plan the learner put off")
    case .todo:
      Text(verbatim: "")
    }
  }
}

private struct GuideStepMark: View {
  let step: GuideStep
  let size: CGFloat

  var body: some View {
    switch step.state {
    case .done:
      Image(systemName: "checkmark")
        .font(.system(size: size * 0.43, weight: .bold))
        .foregroundStyle(Color(.systemBackground))
        .frame(width: size, height: size)
        .background(.success, in: .circle)
    case .current:
      Image(systemName: step.symbol)
        .font(.system(size: size * 0.4, weight: .medium))
        .foregroundStyle(.successText)
        .frame(width: size, height: size)
        .background(Color.success.opacity(0.1), in: .circle)
        .overlay { Circle().strokeBorder(Color.success, lineWidth: 2) }
        .background { Circle().strokeBorder(Color.success.opacity(0.15), lineWidth: 8).padding(-8) }
    case .working:
      Image(systemName: step.symbol)
        .font(.system(size: size * 0.4, weight: .medium))
        .foregroundStyle(.successText)
        .frame(width: size, height: size)
        .background(Color(.systemBackground), in: .circle)
        .overlay {
          ZStack {
            Circle().strokeBorder(Color.border, lineWidth: 3)
            Circle()
              .trim(from: 0, to: max(0.05, min(1, step.share)))
              .stroke(Color.success, style: StrokeStyle(lineWidth: 3, lineCap: .round))
              .rotationEffect(.degrees(-90))
              .padding(1.5)
              .animation(.linear(duration: 1), value: step.share)
          }
        }
    case .later:
      Image(systemName: "minus")
        .font(.system(size: size * 0.4, weight: .medium))
        .foregroundStyle(.mutedForeground)
        .frame(width: size, height: size)
        .background(Color(.systemBackground), in: .circle)
        .overlay {
          Circle().strokeBorder(
            Color.mutedForeground, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
        }
    case .todo:
      Image(systemName: step.symbol)
        .font(.system(size: size * 0.43, weight: .medium))
        .foregroundStyle(.mutedForeground)
        .frame(width: size, height: size)
        .background(Color(.systemBackground), in: .circle)
        .overlay { Circle().strokeBorder(Color.border, lineWidth: 1) }
    }
  }
}

extension GuideStep {
  /// "Set a goal", with the required answer: "Set a goal · Physics".
  static func goal(_ guide: OnboardingGuide, state: State = .done) -> GuideStep {
    let title =
      if guide.goalAnswers.isEmpty {
        Text("Set a goal", tableName: "Onboarding", comment: "The first step of the first mission")
      } else {
        Text(
          "Set a goal · \(guide.goalAnswers.joined(separator: ", "))", tableName: "Onboarding",
          comment: "The first step of the first mission, with what the learner picked for it")
      }

    return GuideStep(id: "goal", state: state, symbol: "scope", title: title)
  }

  /// Personalize, with what it asks: "2 questions · Optional".
  static func personalize(_ guide: OnboardingGuide, state: State) -> GuideStep {
    personalize(
      questions: guide.planQuestions, testMinutes: guide.testMinutes, state: state)
  }

  static func personalize(questions: Int, testMinutes: Int?, state: State) -> GuideStep {
    GuideStep(
      id: "personalize", state: state, symbol: "slider.horizontal.3",
      title: Text(OnboardingCopy.personalizeStep),
      detail: state == .done || state == .later
        ? nil : Text(personalizeFacts(questions: questions, testMinutes: testMinutes)))
  }

  static var questionsLater: GuideStep {
    GuideStep(
      id: "personalize", state: .later, symbol: "minus",
      title: Text(
        "Questions for later", tableName: "Onboarding",
        comment: "A step of the first mission the learner put off: the plan's questions"))
  }

  private static func personalizeFacts(questions: Int, testMinutes: Int?) -> String {
    let optional = String(
      localized: "Optional", table: "Onboarding",
      comment: "[plan-label] Beside what personalizing asks, such as 2 questions: it can be skipped"
    )

    let asks: String =
      switch (questions, testMinutes) {
      case (0, .some):
        String(
          localized: "A short test", table: "Onboarding",
          comment: "What personalizing asks of a language goal: only its level test")
      case (_, .some):
        String(
          localized: "\(questions) questions and a short test", table: "Onboarding",
          comment: "What personalizing asks: the plan's questions and a language's level test")
      // Only About you's questions are left, which have their own intro.
      case (0, nil):
        String(
          localized: "About you", table: "Onboarding",
          comment: "What personalizing asks when only questions about the learner are left")
      case (_, nil):
        String(
          localized: "\(questions) questions", table: "Onboarding",
          comment: "[setup-count] What personalizing asks: the questions that shape the plan")
      }

    return [asks, optional].joinedFacts()
  }

  /// Lesson 1: its title once written, else about how long it takes.
  static func lesson(
    _ guide: OnboardingGuide, title: String?, state: State, kind: LessonKind = .ready
  ) -> GuideStep {
    let detail: Text? =
      if let minutes = guide.lesson.preparationMinutes, title == nil {
        Text(
          "About \(studyDuration(minutes: minutes)) to prepare", tableName: "Onboarding",
          comment: "How long the learner's first lesson takes to prepare, such as About 2 min")
      } else {
        title.map { Text(verbatim: $0) }
      }

    return GuideStep(
      id: "lesson", state: state,
      symbol: kind == .writing ? "book" : title == nil ? "clock" : "play",
      title: Text(OnboardingCopy.lessonOne), detail: detail)
  }

  enum LessonKind {
    case ready
    case writing
  }

  static func plan(state: State = .todo) -> GuideStep {
    GuideStep(
      id: "plan", state: state, symbol: "map",
      title: Text(
        "See your plan", tableName: "Onboarding",
        comment: "The last step of the first mission: the learner's plan"),
      detail: state == .done
        ? nil
        : Text(
          "What to study next", tableName: "Onboarding",
          comment: "Under See your plan: what the plan shows"))
  }
}

extension GuideStep.State {
  init(_ state: Components.Schemas.OnboardingGuide.StepsPayloadPayload.StatePayload) {
    switch state {
    case .done: self = .done
    case .current: self = .current
    case .later: self = .later
    case .todo, .unrecognized: self = .todo
    }
  }
}

extension OnboardingGuide {
  func state(_ key: Components.Schemas.OnboardingGuide.StepsPayloadPayload.KeyPayload)
    -> GuideStep.State
  {
    steps.first { $0.key == key }.map { GuideStep.State($0.state) } ?? .todo
  }

  /// The goal's required questions are still ahead, such as an exam's country or version.
  var requiredLeft: Bool { state(.goal) != .done }

  /// Personalize has something to ask: the plan's questions, About you or a level test.
  var asksAnything: Bool {
    planQuestions > 0 || aboutYouQuestions > 0 || testMinutes != nil
  }
}

enum OnboardingCopy {
  static var personalize: LocalizedStringResource {
    LocalizedStringResource(
      "Personalize", table: "Onboarding",
      comment: "[personalize] The button that asks the optional questions shaping the plan. Verb.")
  }

  static var personalizeStep: LocalizedStringResource {
    LocalizedStringResource(
      "personalizeStep", defaultValue: "Personalize", table: "Onboarding",
      comment:
        "[mission-step] The step of the first mission that asks the optional questions shaping the plan."
    )
  }

  static var lessonOne: LocalizedStringResource {
    LocalizedStringResource(
      "Lesson 1", table: "Onboarding", comment: "The learner's first lesson")
  }

  static var playLessonOne: LocalizedStringResource {
    LocalizedStringResource(
      "Play lesson 1", table: "Onboarding",
      comment: "Opens the learner's first lesson, written already, before personalizing")
  }

  static var waitForLessonOne: LocalizedStringResource {
    LocalizedStringResource(
      "Wait for lesson 1", table: "Onboarding",
      comment: "Skips personalizing for now and waits while the first lesson is written")
  }
}

/// Main's `MissionDashes`: the first mission's four steps at the top of a Personalize question,
/// the second filling as its questions are answered.
struct MissionDashes: View {
  /// How far Personalize is, 0 to 1.
  let share: Double

  var body: some View {
    MeterParts(
      parts: [
        .init(fill: .color(.success)),
        .init(fill: .share(max(0.08, min(1, share)))),
        .init(fill: .track),
        .init(fill: .track),
      ],
      height: 4, gap: 6
    )
    .frame(width: 200, height: 4)
    .accessibilityElement()
    .accessibilityLabel(
      Text(
        "Personalize, step 2 of 4", tableName: "Onboarding",
        comment: "Where a question sits among the first mission's four steps")
    )
    .accessibilityValue(Text(share, format: .percent.precision(.fractionLength(0))))
  }
}
