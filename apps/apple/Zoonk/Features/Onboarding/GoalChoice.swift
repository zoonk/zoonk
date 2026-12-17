import SwiftUI

/// What a press on the goal's choice opens once the goal is made.
enum GoalChoiceStart: Equatable {
  /// Lesson 1, written already.
  case play
  case tailor
  /// Lesson 1's wait, on its first question.
  case wait
  /// A lesson to try, from lesson 1's wait.
  case sample(String)
}

/// Where the goal's setup opens after a press: the goal's own wait, tailoring, or over it a lesson.
enum GoalOpens: Equatable {
  case wait
  case tailor
  case lesson(String)
  case sample(String)

  init(_ start: GoalChoiceStart, firstLesson: Components.Schemas.OnboardingFirstLesson?) {
    switch start {
    case .sample(let id): self = .sample(id)
    case .tailor: self = .tailor
    case .play where firstLesson?.status == .ready: self = .lesson(firstLesson?.id ?? "")
    case .play, .wait: self = .wait
    }
  }
}

extension OnboardingDraft {
  /// Main's `offersChoice`: one goal the learner can start now is started from its choice; anything
  /// else from its card.
  var offersChoice: Bool {
    guard status == .understood,
      case .PathGoalUnderstandingGoals(let understood)? = understanding?.value1
    else { return false }

    return understood.goals.count == 1 && activeGoalsLeft != 0
  }

  /// Material that couldn't be read opens on the card, where it can be fixed.
  var hasUnreadMaterial: Bool {
    materialMissing || sources.contains { $0.readStatus == .unreadable }
  }
}

/// Main's `GoalChoice`: once the goal is read, how to start it. Nothing is made of the goal until a
/// press. Lesson 1 written: its card, and "Tailor my plan first" with what it costs. Not written:
/// one line for lesson 1 with its time, and the lessons to try meanwhile.
struct GoalChoiceView: View {
  let draft: OnboardingDraft
  let goal: Components.Schemas.PathGoalDraftOutput
  let isCreating: Bool
  let error: GoalError?
  let onStart: (GoalChoiceStart) -> Void
  let onEdit: () -> Void

  @State private var started: GoalChoiceStart?

  var body: some View {
    let blocked = error?.needsAccount == true || error?.limit?.isPlusLimit == true

    ZoonkList {
      StepHeader(title: Text(verbatim: goal.displayName ?? goal.title))

      if let opening = draft.opening {
        Section {
          LessonOneCard(
            opening: opening, isBusy: isOnItsWay(.play), isDisabled: isCreating || blocked
          ) {
            start(.play)
          }
          .listRowSeparator(.hidden)

          if let tailor = draft.tailor, tailor.questions > 0 || tailor.testMinutes != nil {
            TailorCard(
              tailor: tailor, isBusy: isOnItsWay(.tailor), isDisabled: isCreating || blocked
            ) {
              start(.tailor)
            }
            .listRowSeparator(.hidden)
          }
        }
      } else {
        Section {
          UnwrittenLessonOne(isExam: goal.kind == .exam, minutes: draft.preparationMinutes)
        }
        .listRowSeparator(.hidden)

        Meanwhile(
          goal: goal, playing: isCreating ? sampleOnItsWay : nil,
          isDisabled: isCreating || blocked
        ) {
          start(.sample($0))
        }
      }

      if let error {
        GoalErrorSection(error: error)
      }
    }
    .bottomBar {
      if !blocked {
        BusyButton(isBusy: isOnItsWay(draft.opening == nil ? .wait : .play)) {
          start(draft.opening == nil ? .wait : .play)
        } label: {
          if draft.opening != nil {
            Text(
              LocalizedStringResource(
                "playLesson", defaultValue: "Play", table: "Onboarding",
                comment:
                  "[play-lesson] Button that opens the first lesson, written already, to study it now. Not audio or a game."
              ))
          } else {
            Text(
              "Get lesson 1", tableName: "Onboarding",
              comment:
                "Button that asks for the learner's first lesson, which is then written for them.")
          }
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .disabled(isCreating && !isOnItsWay(draft.opening == nil ? .wait : .play))
      }
    }
    .toolbar {
      ToolbarItem(placement: .primaryAction) {
        Button(action: onEdit) {
          Text(
            "Edit", tableName: "Onboarding", comment: "Opens what was read of the goal to change it"
          )
        }
        .disabled(isCreating)
      }
    }
    .loadsSampleLessons()
  }

  private var sampleOnItsWay: String? {
    if case .sample(let id)? = started { id } else { nil }
  }

  private func isOnItsWay(_ start: GoalChoiceStart) -> Bool {
    isCreating && started == start
  }

  private func start(_ start: GoalChoiceStart) {
    guard !isCreating else { return }
    started = start
    onStart(start)
  }
}

/// Lesson 1's card: the play ring, "Ready now", its title and "Lesson 1 · 4 min". It acts on its own
/// tap, and never draws as a picked option.
private struct LessonOneCard: View {
  let opening: Components.Schemas.PathOnboardingDraft.OpeningPayload
  let isBusy: Bool
  let isDisabled: Bool
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      VStack(alignment: .leading, spacing: 16) {
        HStack {
          ReadyMark()

          Spacer(minLength: 12)

          HStack(spacing: 6) {
            Circle()
              .fill(Color.success)
              .frame(width: 8, height: 8)
              .accessibilityHidden(true)

            Text(
              "Ready now", tableName: "Onboarding", comment: "A lesson that can be opened at once."
            )
            .typeStyle(.meta.weight(.medium))
            .foregroundStyle(.successText)
          }
        }

        VStack(alignment: .leading, spacing: 4) {
          Text(verbatim: opening.title)
            .typeStyle(.sectionTitle)
            .foregroundStyle(Color(.foreground))
            .multilineTextAlignment(.leading)

          LessonOneFacts(minutes: opening.minutes)
        }
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .contentShape(.rect)
      .panel()
    }
    .buttonStyle(.plain)
    .disabled(isDisabled)
    .accessibilityElement(children: .combine)
    .accessibilityBusy(isBusy)
  }
}

/// "Tailor my plan first" over a plan's line of stops, with its questions and time.
private struct TailorCard: View {
  let tailor: Components.Schemas.PathOnboardingDraft.TailorPayload
  let isBusy: Bool
  let isDisabled: Bool
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      VStack(alignment: .leading, spacing: 16) {
        ChoicePlanLine()

        HStack(alignment: .lastTextBaseline, spacing: 12) {
          VStack(alignment: .leading, spacing: 4) {
            Text(
              "Tailor my plan first", tableName: "Onboarding",
              comment: "Beside lesson 1's card: answer the setup questions before playing"
            )
            .typeStyle(.sectionTitle)
            .foregroundStyle(Color(.foreground))

            Text(facts)
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
          }
          .frame(maxWidth: .infinity, alignment: .leading)

          if isBusy {
            ProgressView()
              .controlSize(.small)
          } else {
            DisclosureChevron()
          }
        }
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .leading)
      .contentShape(.rect)
      .panel()
    }
    .buttonStyle(.plain)
    .disabled(isDisabled)
    .accessibilityElement(children: .combine)
    .accessibilityBusy(isBusy)
  }

  /// "3 questions · about 1 min", or with the level test it offers.
  private var facts: String {
    let time = studyDuration(minutes: max(1, tailor.minutes))

    if tailor.testMinutes == nil {
      return String(
        localized: "\(tailor.questions) questions · about \(time)", table: "Onboarding",
        comment: "What tailoring the plan first asks, and how long it takes")
    }

    if tailor.questions == 0 {
      return String(
        localized: "A level test · about \(time)", table: "Onboarding",
        comment: "Tailoring the plan first asks only a level test, and how long it takes")
    }

    return String(
      localized: "\(tailor.questions) questions and a level test · about \(time)",
      table: "Onboarding",
      comment: "What tailoring the plan first asks, with a level test, and how long it takes")
  }
}

/// A plan's line of stops, as a picture and not a choice. Each stop sits in the middle of its quarter
/// of what the run-on fade leaves, so the line reaches back until the first one starts on the
/// column's edge, as main's does.
private struct ChoicePlanLine: View {
  @State private var width = 0.0

  var body: some View {
    StopsLine(
      stops: [.init(.later), .init(.later), .init(.later, kind: .practice), .init(.later)],
      next: nil, state: .later, runsOn: true, label: Text(verbatim: "")
    )
    .padding(.leading, -Self.reach(width))
    .frame(maxWidth: .infinity)
    .onGeometryChange(for: Double.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .accessibilityHidden(true)
  }

  /// Four cells share the width the fade (at most 40) leaves, and a later stop's mark is 28 wide.
  private static func reach(_ width: Double) -> Double {
    max(0, (width - 152) / 7)
  }
}

/// Lesson 1 still to be written: a hollow stop, "Lesson 1" and about how long it takes.
private struct UnwrittenLessonOne: View {
  let isExam: Bool
  let minutes: Int?

  @ScaledMetric(relativeTo: .subheadline) private var mark = 40.0

  var body: some View {
    WaitPanel {
      HStack(spacing: 12) {
        Image(systemName: "book")
          .typeStyle(.rowTitle)
          .foregroundStyle(.mutedForeground)
          .frame(width: mark, height: mark)
          .overlay(
            Circle().strokeBorder(Color.input, style: StrokeStyle(lineWidth: 2, dash: [4, 4]))
          )
          .accessibilityHidden(true)

        ViewThatFits(in: .horizontal) {
          HStack {
            title
            Spacer(minLength: 12)
            time
          }

          VStack(alignment: .leading, spacing: 2) {
            title
            time
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .padding(12)
      .accessibilityElement(children: .combine)
    }
  }

  private var title: some View {
    Text(
      "Lesson 1", tableName: "Onboarding",
      comment: "The learner's first lesson, still to be written"
    )
    .typeStyle(.rowTitle)
    .foregroundStyle(Color(.foreground))
  }

  @ViewBuilder private var time: some View {
    if let minutes {
      let time = studyDuration(minutes: minutes)

      Group {
        if isExam {
          Text(
            "about \(time) to prepare", tableName: "Onboarding",
            comment: "How long an exam's first lesson takes to prepare, such as about 4 min")
        } else {
          Text(
            "about \(time) to write", tableName: "Onboarding",
            comment: "How long the first lesson takes to write, such as about 2 min")
        }
      }
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
    }
  }
}

/// The lessons to try while lesson 1 is written; with none, the plan's line of stops as a picture.
private struct Meanwhile: View {
  let goal: Components.Schemas.PathGoalDraftOutput
  let playing: String?
  let isDisabled: Bool
  let play: (String) -> Void

  @Environment(SampleLessonsStore.self) private var store

  var body: some View {
    let except = WaitingGoal(primaryCourseID: nil, targetLanguage: goal.targetLanguage)

    if store.lessons(except: except).isEmpty {
      Section {
        ChoicePlanLine()
      }
      .listRowSeparator(.hidden)
    } else {
      SampleLessonsSection(
        tried: .entry, except: except, play: play, playing: playing
      )
      .disabled(isDisabled)
    }
  }
}
