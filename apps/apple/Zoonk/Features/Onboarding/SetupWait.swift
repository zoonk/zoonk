import Foundation

/// Main's `getSetupWait`: what a goal's setup waits for, from lesson 1, the plan and the run. Lesson 1
/// comes first: it's written before the rest of the plan, and starting it is what the learner is here
/// for. One who asked to tailor the plan is here for the plan.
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
    tailor: Bool
  ) {
    let status = firstLesson.map(FirstLessonStatus.init)

    if plan.isDone, tailor || status == nil || status == .done || status == .stopped {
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
    case .lesson, .plan, .stopped:
      nil
    }
  }

  /// Main's `LESSON_ONE_SECONDS`: how long each kind's lesson 1 takes after its goal is made, the
  /// measured medians.
  static func lessonOneSeconds(_ kind: Components.Schemas.PathGoal.KindPayload) -> Double {
    switch kind {
    case .exam: 240
    case .language: 60
    case .learn, .explain, .unrecognized: 120
    }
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
