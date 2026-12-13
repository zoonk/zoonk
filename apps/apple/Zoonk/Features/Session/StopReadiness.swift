import Foundation

typealias LessonStatus = Components.Schemas.LessonGenerationStatus

struct LessonRead: Equatable {
  let lessonID: String
  let status: LessonStatus
  let setAside: Bool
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

  /// `read` is the lesson's readiness, `writing` what the learner's start was told, and `runEnded`
  /// that the run writing anything but a lesson ended, whatever it wrote.
  init(stop: GoalStop, read: LessonRead?, writing: StopWriting?, runEnded: Bool) {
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
      self = (isAsked && !runEnded) || stop.wait == .writing ? .writing : .ready
      return
    }

    let read = read?.lessonID == stop.lessonId ? read : nil

    if read?.setAside == true {
      self = .setAside
      return
    }

    switch read?.status {
    case .generating:
      self = .writing
    case .failed:
      self = .failed
    case .ready, .notStarted, .unrecognized:
      self = .ready
    case nil:
      self = isAsked || stop.wait == .writing ? .writing : .ready
    }
  }
}
