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
    } else if let stop, !plan.isDone || stop == .connection {
      // Past a built plan only lesson 1 is still waited for: its reads lost reach it as a lost
      // connection, with Reconnect.
      self = .stopped(stop)
    } else if status == .done || status == .stopped {
      self = .plan(plan.readingNotice ? .notice : .building)
    } else if status == .writing {
      self = .lesson(.writing)
    } else {
      self = .lesson(plan.readingNotice ? .notice : .preparing)
    }
  }

  /// Main's plan wait: once the plan is read as built, the run's later stream says nothing the wait
  /// needs, unless the run stopped or lesson 1 is still written and its reads were lost.
  static func planStop(
    _ run: FollowedRun, planBuilt: Bool, firstLesson: GenerationWait.FirstLesson?
  )
    -> GenerationFailure?
  {
    let writes = firstLesson.map { FirstLessonStatus($0) == .writing } ?? false
    return planBuilt && !run.isStopped && !writes ? nil : run.failure
  }

  var isReadingNotice: Bool {
    self == .lesson(.notice) || self == .plan(.notice)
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
