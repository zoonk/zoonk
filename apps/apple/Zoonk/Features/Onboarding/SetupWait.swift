import Foundation

enum SetupWait: Equatable {
  enum LessonPhase: Equatable {
    case notice
    case preparing
    case writing
  }

  enum PlanPhase: Equatable {
    case building
    case notice
  }

  /// What holds lesson 1, so nothing here is worth waiting for.
  case held(HelpLimit, GenerationWait.FirstLesson?)
  case lesson(LessonPhase)
  case lessonReady(GenerationWait.FirstLesson)
  case plan(PlanPhase)
  case planReady
  case stopped(GenerationFailure)

  struct PlanReadiness: Equatable {
    var readingNotice = false
    var ready = false

    /// For a screen that only waits for lesson 1, whatever the rest of the plan is on.
    static let none = PlanReadiness()

    var isDone: Bool { ready && !readingNotice }
  }

  init(
    firstLesson: GenerationWait.FirstLesson?, plan: PlanReadiness, stop: GenerationFailure?,
    planRevealed: Bool = false, limit: HelpLimit? = nil
  ) {
    let status = firstLesson.map(FirstLessonStatus.init)

    if let limit, !(plan.isDone && planRevealed) {
      self = .held(limit, firstLesson)
    } else if plan.isDone, planRevealed || status == nil || status == .done || status == .stopped {
      self = .planReady
    } else if let firstLesson, status == .ready {
      self = .lessonReady(firstLesson)
    } else if let stop {
      self = .stopped(stop)
    } else if status == .done || status == .stopped {
      self = .plan(plan.readingNotice ? .notice : .building)
    } else if status == .writing {
      self = .lesson(.writing)
    } else {
      self = .lesson(plan.readingNotice ? .notice : .preparing)
    }
  }

  var isReadingNotice: Bool {
    self == .lesson(.notice) || self == .plan(.notice)
  }

  enum ReadyNews: Equatable {
    case lessonOne
    case plan
  }

  /// Main's `PlanWait` status line: what turned ready while the wait was open, said again each time
  /// it changes, so lesson 1 ready and then the plan are both heard. Ready as it opened says nothing.
  func readyNews(opened: SetupWait) -> ReadyNews? {
    switch self {
    case .lessonReady:
      if case .lessonReady = opened { nil } else { .lessonOne }
    case .planReady:
      opened == .planReady ? nil : .plan
    case .held, .lesson, .plan, .stopped:
      nil
    }
  }

  /// Main's `LESSON_ONE_SECONDS`: how long each kind's lesson 1 usually takes after its goal is
  /// made, or the guide's own estimate when that's longer.
  static func lessonOneSeconds(
    _ kind: Components.Schemas.PathGoal.KindPayload, preparationMinutes: Int? = nil
  ) -> Double {
    let usual: Double =
      switch kind {
      case .exam: 240
      case .learn, .language, .explain, .unrecognized: 120
      }

    return max(usual, Double(preparationMinutes ?? 0) * 60)
  }
}

/// The onboarding read's word for lesson 1, which the run's events only say in part.
enum FirstLessonStatus: Equatable {
  case writing
  case ready
  case done
  case stopped

  init(_ lesson: GenerationWait.FirstLesson) {
    if lesson.isDone {
      self = .done
    } else if lesson.isReady {
      self = .ready
    } else if lesson.isStopped {
      self = .stopped
    } else {
      self = .writing
    }
  }
}

extension GoalOnboarding {
  /// What holds lesson 1 before the learner tries it, dropped once its day has come.
  func lessonLimit(now: Date = .now) -> HelpLimit? {
    guard let limit = guide.lesson.hold?.limit,
      let tier = LearnerTier(rawValue: limit.tier.rawValue)
    else { return nil }

    let held = HelpLimit.reached(
      period: limit.period.rawValue, tier: tier, availableAt: limit.availableAt)
    return held.isOpen(at: now) ? nil : held
  }

  /// Whether a ready lesson is theirs to play while a limit holds lesson 1: one more of them, or the
  /// one they left.
  func playsReady(_ allowance: PlanAllowance?) -> Bool {
    guide.lesson.hold?.playsReady == true || allowance?.unfinishedLesson != nil
  }
}

extension GenerationWait.FirstLesson {
  init(_ read: Components.Schemas.OnboardingFirstLesson) {
    self.init(
      id: read.id, title: read.title, minutes: read.minutes,
      isReady: read.status == .ready || read.status == .done, isDone: read.status == .done,
      isStopped: read.status == .stopped)
  }
}

extension SetupWait.PlanReadiness {
  init(_ read: GoalOnboarding) {
    self.init(readingNotice: read.planReadiness.readingNotice, ready: read.planReadiness.ready)
  }
}
