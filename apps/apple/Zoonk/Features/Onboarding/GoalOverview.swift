import SwiftUI

/// Where the goal's setup opens after the press that made it: its steps, every one when Personalize
/// was pressed, its overview once what's required is answered, or over them lesson 1, written
/// already.
enum GoalOpens: Equatable {
  /// The goal was made before its overview, which is still to show.
  case overview
  case setup(tailor: Bool)
  case lesson(String)

  init(_ press: OverviewPress?, firstLesson: Components.Schemas.OnboardingFirstLesson?) {
    if press == .lesson, firstLesson?.status == .ready, let id = firstLesson?.id {
      self = .lesson(id)
    } else if press == nil {
      self = .overview
    } else {
      self = .setup(tailor: press == .personalize)
    }
  }
}

/// What the overview's two actions ask for.
enum OverviewPress: Equatable {
  case personalize
  /// Lesson 1 first: played when it's written, else waited for. Either saves `questionsLater`.
  case lesson
}

/// Main's `GoalOverview`: the goal's name, the buddy's one sentence and "Your first mission" with its
/// four steps, from `guide`. A later goal gets Personalize and lesson 1 only, with no buddy and no
/// mission. Personalize is the main action; above it, quiet, "Play lesson 1" when it's written,
/// "Wait for lesson 1" when not.
struct GoalOverview: View {
  /// The goal's kind, as the draft's and the goal's own kinds name it: `language`, `exam`, `learn`.
  enum Kind {
    case course, language, exam

    init(_ rawValue: String) {
      self =
        switch rawValue {
        case "language": .language
        case "exam": .exam
        default: .course
        }
    }
  }

  let name: String
  /// What the goal plays, drawn above its name.
  var instrument: InstrumentChoice?
  let kind: Kind
  let guide: OnboardingGuide
  /// What the press under way asked for, which its button spins for.
  var busy: OverviewPress?
  var isDisabled = false
  var error: GoalError?
  let onPress: (OverviewPress) -> Void
  /// Opens what was read of the goal, before it's made.
  var onEdit: (() -> Void)?

  @Environment(LearnerSummaryStore.self) private var learner

  /// Nothing is written before it can be tried: it's ready, or a limit answers the try.
  private var isLessonReady: Bool { guide.lesson.state == .ready || guide.lesson.hold != nil }
  /// Required questions left have no way around them: Continue asks them first.
  private var asks: Bool { guide.asksAnything || guide.requiredLeft }

  var body: some View {
    ZoonkList {
      StepHeader(
        title: Text(verbatim: name), says: guide.firstGoal ? says : nil, instrument: instrument)

      Section {
        GuideSteps(steps: steps)
      } header: {
        if guide.firstGoal {
          SectionTitle(
            Text(
              "Your first mission", tableName: "Onboarding",
              comment: "Over the steps a new learner takes from their goal to their plan"))
        }
      }
      .listRowSeparator(.hidden)

      if let error {
        GoalErrorSection(error: error)
      }
    }
    .bottomBar {
      if asks, !guide.requiredLeft {
        BusyButton(isBusy: busy == .lesson, icon: isLessonReady ? .play : nil) {
          onPress(.lesson)
        } label: {
          Text(isLessonReady ? OnboardingCopy.playLessonOne : OnboardingCopy.waitForLessonOne)
        }
        .quietAction()
        .disabled(isDisabled)
      }

      BusyButton(isBusy: busy == (asks ? .personalize : .lesson)) {
        onPress(asks ? .personalize : .lesson)
      } label: {
        if guide.requiredLeft {
          Text(
            "Continue", tableName: "Onboarding",
            comment: "Asks a goal's required questions, such as an exam's country, before the rest")
        } else if asks {
          Text(OnboardingCopy.personalize)
        } else {
          Text(isLessonReady ? OnboardingCopy.playLessonOne : OnboardingCopy.waitForLessonOne)
        }
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
      .disabled(isDisabled)
    }
    .toolbar {
      if let onEdit {
        ToolbarItem(placement: .primaryAction) {
          Button(action: onEdit) {
            Text(
              "Edit", tableName: "Onboarding",
              comment: "Opens what was read of the goal to change it")
          }
          .disabled(isDisabled)
        }
      }
    }
  }

  private var steps: [GuideStep] {
    let lesson = GuideStep.lesson(
      guide, title: isLessonReady ? guide.lesson.title : nil, state: asks ? .todo : .current)
    let personalize = GuideStep.personalize(guide, state: guide.requiredLeft ? .todo : .current)

    guard guide.firstGoal else {
      return asks ? [personalize, lesson] : [lesson]
    }

    let goal = GuideStep.goal(guide, state: guide.state(.goal))
    return asks ? [goal, personalize, lesson, .plan()] : [goal, lesson, .plan()]
  }

  /// "I'm Zu, and I'll use your answers to choose lessons that fit what you know." With nothing to
  /// ask, what the wait for lesson 1 says.
  private var says: Text {
    guard asks else {
      return isLessonReady
        ? Text(OnboardingCopy.tryLessonOne) : Text(OnboardingCopy.lessonOneTakesAWhile)
    }

    let buddy = learner.buddyDisplayName

    return switch kind {
    case .language:
      Text(
        "I’m \(buddy), and I’ll use your answers to choose lessons that fit what you can already say.",
        tableName: "Onboarding",
        comment: "The buddy on a language goal's overview; the argument is the buddy's name")
    case .exam:
      Text(
        "I’m \(buddy), and I’ll use your answers to choose lessons that fit what you need to practice.",
        tableName: "Onboarding",
        comment: "The buddy on an exam goal's overview; the argument is the buddy's name")
    case .course:
      Text(
        "I’m \(buddy), and I’ll use your answers to choose lessons that fit what you know.",
        tableName: "Onboarding",
        comment: "The buddy on a goal's overview; the argument is the buddy's name")
    }
  }
}

extension OnboardingDraft {
  /// Main's `offersChoice`: one goal the learner can start now is started from its overview;
  /// anything else from its card.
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
