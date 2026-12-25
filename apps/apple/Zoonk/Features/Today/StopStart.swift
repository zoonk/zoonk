import Foundation

typealias StudyBlockOpening = Components.Schemas.StudyBlockOpening

struct StopPlace: Hashable, Sendable {
  let goalID: String
  let stopKey: String
}

extension StopPlace {
  init(_ stop: GoalStop, goalID: String) {
    self.init(goalID: goalID, stopKey: stop.key)
  }
}

enum StopStart: Equatable, Sendable {
  case started(StudyBlockOpening, next: GoalNext)
  /// The stop the learner saw is gone: `next` is what's there.
  case changed(GoalNext)
  case waiting(StopWriting)
  case plusRequired
  case needsChoice
}

enum StopWriting: Hashable, Sendable {
  enum Content: String, Sendable { case essay, lesson, mock, questions }

  /// A mock's run is read from the goal's mocks, and a lesson already written by then has none.
  case writing(Content, run: String?)
  /// Every draft was held back by its checks; the plan moved on without it.
  case setAside
  case refused(LessonRunRefusal)

  var isRunning: Bool {
    if case .writing = self { true } else { false }
  }
}

struct StopSkip: Equatable, Sendable {
  let next: GoalNext
  /// False when the stop was already gone, so nothing was skipped.
  let skipped: Bool
  /// What skipping the block's last stop finished; nil while the block has stops left.
  let story: CompletionStory?
}

struct StudyBlockPlace: Hashable, Sendable {
  let sessionID: String
  let blockID: String
}

enum StudyDestination: Hashable, Sendable {
  case blockStory(StudyBlockPlace)
  /// The Trickster's intro, before his fight's first question.
  case challenge(planItemID: String, sessionID: String)
  case checkpoint(blockID: String, sessionID: String)
  case essay(blockID: String, start: WritingStart?)
  case examChoice
  case lesson(lessonID: String, sessionID: String, blockID: String)
  case mistakesPractice(blockID: String)
  case mock(blockID: String, sessionID: String)
  case questionBlock(blockID: String, sessionID: String)
  case subscription
  case today
  /// The session's screen on that stop, which waits for it there or says why it can't start.
  case upNext(StopPlace)
  /// What the learner saw changed, so nothing opened: the screen draws what came back.
  case changed(GoalNext?)
}

extension StudyDestination {
  init(_ opening: StudyBlockOpening) {
    switch opening {
    case .StudyBlockOpeningLesson(let lesson):
      self = .lesson(
        lessonID: lesson.lessonId, sessionID: lesson.sessionId, blockID: lesson.blockId)
    case .StudyBlockOpeningEssay(let essay):
      self = .essay(blockID: essay.blockId, start: nil)
    case .StudyBlockOpeningChallenge(let challenge):
      self = .challenge(planItemID: challenge.planItemId, sessionID: challenge.sessionId)
    case .StudyBlockOpeningCheckpoint(let checkpoint):
      self = .checkpoint(blockID: checkpoint.blockId, sessionID: checkpoint.sessionId)
    case .StudyBlockOpeningMock(let mock):
      self = .mock(blockID: mock.blockId, sessionID: mock.sessionId)
    case .StudyBlockOpeningSession(let session):
      self =
        session.blockId.map { .questionBlock(blockID: $0, sessionID: session.sessionId) } ?? .today
    case .StudyBlockOpeningMistakesPractice(let practice):
      self = .mistakesPractice(blockID: practice.blockId)
    case .StudyBlockOpeningChanged, .StudyBlockOpeningToday,
      .StudyBlockOpeningUnknown, .StudyBlockOpeningUnwrittenLesson:
      self = .today
    }
  }
}

/// How a stop's start, tapped away from Today, ended for the visit that asked.
enum StopOpening: Equatable {
  case opened(StudyDestination)
  case failed
}

extension VisitRequest<StopOpening> {
  func open(_ stop: StopPlace, today: TodayStore, router: AppRouter) {
    run {
      switch await today.start(stop) {
      case .done(let destination): .opened(destination)
      case .failed: .failed
      case .obsolete: nil
      }
    } then: { outcome in
      guard case .opened(let destination) = outcome else { return }

      // What changed since the page was read shows on Today, as a tap there would.
      if case .changed = destination {
        router.showRoot(of: .today)
      } else {
        router.openStudy(destination)
      }
    }
  }
}
