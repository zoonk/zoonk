import Foundation

typealias LessonStatus = Components.Schemas.LessonGenerationStatus

struct LessonRead: Equatable {
  let lessonID: String
  let status: LessonStatus
  let setAside: Bool
}

/// How the run writing a stop that isn't a lesson ended; `written` also once nothing writes it anymore.
enum StopRunEnd: Equatable {
  case written
  case stopped
}

/// Whether the stop Up next shows can start. Nothing known against it means it can: a start says
/// itself when its content isn't written.
enum StopReadiness: Equatable {
  case ready
  case writing
  case failed
  /// Every draft was held back by its checks; the plan moved on without it.
  case setAside
  case refused(LessonRunRefusal)

  /// `read` is the lesson's readiness, `writing` what the learner's start was told, and `runEnd`
  /// how the run writing anything but a lesson ended. As on main, Start then takes what there is,
  /// and after a run that stopped it's Try again.
  init(stop: GoalStop, read: LessonRead?, writing: StopWriting?, runEnd: StopRunEnd?) {
    switch writing {
    case .refused(let refusal):
      self = .refused(refusal)
      return
    case .setAside:
      self = .setAside
      return
    case .writing, nil:
      break
    }

    let isAsked = writing?.isRunning == true

    guard stop.kind == .lesson else {
      switch runEnd {
      case .stopped: self = .failed
      case .written: self = stop.wait == .writing ? .writing : .ready
      case nil: self = isAsked || stop.wait == .writing ? .writing : .ready
      }
      return
    }

    let read = read?.lessonID == stop.lessonId ? read : nil
    let isAwaited = isAsked || stop.wait == .writing

    if read?.setAside == true {
      self = .setAside
      return
    }

    switch read?.status {
    case .generating:
      self = .writing
    case .failed:
      self = .failed
    case .ready, .unrecognized:
      self = .ready
    // Readiness names a run from its start, so an awaited lesson that has none couldn't be written.
    case .notStarted:
      self = isAwaited ? .failed : .ready
    case nil:
      self = isAwaited ? .writing : .ready
    }
  }
}
