import Foundation

enum LearnContent: Equatable, Sendable {
  case goal(LearnView)
  case noGoal
  case preparing(goalID: String, displayName: String)
  /// The goal is paused, completed or archived.
  case goalNotActive
}

struct LearnView: Decodable, Equatable, Sendable {
  struct Goal: Decodable, Equatable, Sendable {
    enum Kind: String, UnknownAPIValue, Sendable {
      case unrecognized
      case exam
      case explain
      case language
      case learn
    }

    let id: String
    let displayName: String
    let kind: Kind
  }

  struct Quiet: OmittableAPIContent, Equatable, Sendable {
    let kind: Components.Schemas.LearnQuietRow.KindPayload
    let stop: GoalStop?
  }

  /// One of the exam's choices the learner hasn't picked yet; the plan studies none of its options.
  struct ExamChoice: OmittableAPIContent, Equatable, Sendable {
    let group: String
    let options: [GoalPlan.ExamChoice.Option]
    var unavailable: [String]?
    let take: Int
  }

  /// A change to the goal's plan, which the Plan and the Focus test show.
  struct PlanChange: OmittableAPIContent, Equatable, Sendable {
    let canApply: Bool
    let canUndo: Bool
    let effect: PlanEffect?
    let id: String
    let quote: PlanChangeQuote?
    let status: String
  }

  /// The document research couldn't read, asked of the learner until they upload or dismiss it.
  struct UploadRequest: OmittableAPIContent, Equatable, Sendable {
    enum Reason: String, Decodable, Sendable {
      case classMaterial
      case noOfficialSource
      case unverified
    }

    struct UnreadableUpload: Decodable, Equatable, Sendable {
      let title: String
    }

    let examDocument: ExamDocument
    let goalId: String
    let goalKind: Goal.Kind
    /// The goal's language, which uploads are read in.
    let language: String
    let reason: Reason
    /// The upload that last answered it had nothing to read on it, so it's asked for again.
    let unreadableUpload: UnreadableUpload?
  }

  /// The learner's allowance, which says how many free lessons are left.
  let allowance: LearnerAllowance?
  var dayEndsAt: Int?
  let exam: ExamMoment?
  let examChoice: ExamChoice?
  /// The exam's last day passed and the learner hasn't said whether they go on.
  let examOver: Bool
  /// The Focus test's first sitting, while Learn suggests it.
  let focusTest: FocusTestSummary.Size?
  let goal: Goal
  /// Whether each lesson of the set is written, by the lesson's id.
  let lessonStatus: [String: LessonStatus]
  /// The day's missions in this goal; none while the learner's onboarding missions last.
  let missions: [StudyMission]
  /// Every onboarding mission ended today, so the daily ones start tomorrow.
  var dailyMissionsTomorrow: Bool
  /// The learner's onboarding missions while they last.
  var onboardingMissions: OnboardingMissions?
  var pageMission: PageMission?
  let countdown: StudyNext.Exam?
  let cover: Components.Schemas.LearnCover
  let finished: FinishedNext?
  let next: GoalStop?
  let quiet: Quiet?
  let progress: Components.Schemas.GoalNumber?
  let road: Components.Schemas.Road?
  let stage: LearnStage?
  var notice: Components.Schemas.LearnQuietRow.KindPayload? { quiet?.kind }

  /// A start or skip answers with the session's next block before Learn refreshes.
  var sessionUpdate: GoalNext?

  var shownCover: Components.Schemas.LearnCover {
    guard cover == .stop || cover == .finished, let sessionUpdate else { return cover }
    if case .finished = sessionUpdate { return .finished }
    return .stop
  }

  var shownFinish: FinishedNext? {
    guard let sessionUpdate else { return finished }
    if case .finished(let value, _) = sessionUpdate { return value }
    return nil
  }

  var coverStop: GoalStop? {
    if shownCover == .finished {
      guard let finish = shownFinish, finish.offer?.isOneStep != true else { return nil }
      return finish.fights.first
    }
    if let sessionUpdate { return sessionUpdate.upNext }
    return next
  }

  var sessionNext: GoalNext {
    if let sessionUpdate { return sessionUpdate }
    if let finished { return .finished(finished, exam: countdown) }
    guard let next, next.kind != .lesson || next.lessonId != nil else {
      return .preparing(writing: next?.wait == .writing, exam: countdown)
    }
    let mock = next.kind == .mock && next.paper?.requested == true ? next : nil
    var stops = stage?.stops ?? []
    if mock == nil && !stops.contains(where: { $0.key == next.key }) { stops.append(next) }
    return .study(
      StudyNext(
        block: StudyBlock(stops: stops, subject: stage?.subject, title: stage?.title),
        datedMock: mock, mistakes: quiet?.kind == .mistakes ? quiet?.stop : nil,
        exam: countdown, following: nil, nextKey: next.key,
        returning: quiet?.kind == .returning ? quiet?.stop : nil, review: nil))
  }
  /// The goal's new lessons (another country or audience, or an onboarding answer) while they're
  /// written, or after writing them stopped; nil when none are owed.
  var rebuild: GoalRebuild? = nil
  /// The newest change to the source material the goal follows, in a sentence.
  let sourceChange: String?
  let uploadRequest: UploadRequest?
  let week: StudiedWeek

  func writtenLessonID(for stop: GoalStop) -> String? {
    guard stop.kind == .lesson, stop.canStart, stop.hold == nil, stop.wait == nil,
      let id = stop.lessonId, lessonStatus[id] == .ready
    else { return nil }
    return id
  }

  var writtenLessonIDs: [String] {
    sessionNext.stops.compactMap(writtenLessonID)
  }

  /// The next lessons being written now, which Learn follows.
  var writingLessonIDs: [String] {
    sessionNext.stops.compactMap { $0.wait == .writing ? $0.lessonId : nil }
  }
}

enum UploadAnswer: Equatable, Sendable {
  case answered
  /// Research read these uploads for an earlier ask (`UPLOAD_ALREADY_READ`).
  case alreadyRead
  /// Nothing could be read on them (`UPLOAD_UNREADABLE`).
  case unreadable
}

struct LearnProblem: Decodable, Sendable {
  struct Body: Decodable, Sendable {
    struct Details: Decodable, Sendable {
      struct Goal: Decodable, Sendable {
        let id: String
        let displayName: String
      }

      let goal: Goal?
    }

    let code: String
    let details: Details?
  }

  let error: Body
}

/// A language goal's practice beside the day.
struct LanguageTodayView: Decodable, Equatable, Sendable {
  struct Pronunciation: Decodable, Equatable, Sendable {
    let count: Int
  }

  struct Speaking: Decodable, Equatable, Sendable {
    /// `open`, `plusRequired` or `callsPaused`.
    let access: String
    /// The paper's exam and level, "B1 Preliminary".
    let title: String
  }

  let pronunciation: Pronunciation?
}

/// A lesson the learner skipped, which leaves the path for the Plan's "Skipped": one tap on Undo
/// brings it back.
struct SkippedLesson: Equatable {
  let owner: AuthenticatedSession
  let place: StopPlace
  /// Every lesson left on its topic went with it.
  let topic: Bool
}

struct LearnStage: Decodable, Equatable, Sendable {
  let id: Int?
  let number: Int?
  let title: String
  let subject: String?
  /// The exam's past papers ask its topic a lot.
  var askedOften: Bool?
  /// Done without a lesson studied, since the learner already knew it.
  var known: Bool?
  let stops: [GoalStop]
  let closer: Components.Schemas.StageCloser?
}

struct PickedStage: Decodable, Equatable, Sendable {
  let lessonStatus: [String: LessonStatus]
  let road: Components.Schemas.Road
  let stage: LearnStage
}
