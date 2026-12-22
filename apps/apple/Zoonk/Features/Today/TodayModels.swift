import Foundation

enum TodayContent: Equatable, Sendable {
  case goal(TodayView)
  case noGoal
  case preparing(goalID: String, displayName: String)
  /// The goal is paused, completed or archived.
  case goalNotActive
}

struct TodayView: Decodable, Equatable, Sendable {
  struct Goal: Decodable, Equatable, Sendable {
    enum Kind: String, UnknownAPIValue, Sendable {
      case unrecognized
      case exam
      case explain
      case language
      case learn
    }

    let examDocument: ExamDocument
    let id: String
    let kind: Kind
    let title: String
  }

  /// Core picks the one notice Today shows, the most pressing first.
  enum Notice: String, OmittableAPIContent, Sendable {
    case exam
    case examChoice
    case focusTest
    case insight
    case practice
    case rebuild
    case sourceChange
    case uploadRequest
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
  /// The Focus test's first sitting, while Today suggests it.
  let focusTest: FocusTestSummary.Size?
  let goal: Goal
  /// At most one, until it's answered.
  let insight: MemoryInsight?
  /// Whether each lesson of the set is written, by the lesson's id.
  let lessonStatus: [String: LessonStatus]
  /// The day's missions in this goal; none while the learner's onboarding missions last.
  let missions: [StudyMission]
  /// Every onboarding mission ended today, so the daily ones start tomorrow.
  var dailyMissionsTomorrow: Bool
  /// The learner's onboarding missions while they last.
  var onboardingMissions: OnboardingMissions?
  var next: GoalNext
  let notice: Notice?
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
    next.stops.compactMap(writtenLessonID)
  }

  /// The next lessons being written now, which Today follows.
  var writingLessonIDs: [String] {
    next.stops.compactMap { $0.wait == .writing ? $0.lessonId : nil }
  }
}

enum UploadAnswer: Equatable, Sendable {
  case answered
  /// Research read these uploads for an earlier ask (`UPLOAD_ALREADY_READ`).
  case alreadyRead
  /// Nothing could be read on them (`UPLOAD_UNREADABLE`).
  case unreadable
}

struct APIProblem: Decodable, Sendable {
  struct Body: Decodable, Sendable {
    let code: String
  }

  let error: Body
}

struct TodayProblem: Decodable, Sendable {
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
    /// The first few.
    let words: [String]
  }

  struct Speaking: Decodable, Equatable, Sendable {
    /// `open`, `plusRequired` or `callsPaused`.
    let access: String
    /// The paper's exam and level, "B1 Preliminary".
    let title: String
  }

  let pronunciation: Pronunciation?
  let speaking: Speaking?
}

/// A lesson the learner skipped, which leaves the path for the Plan's "Skipped": one tap on Undo
/// brings it back.
struct SkippedLesson: Equatable {
  let owner: AuthenticatedSession
  let place: StopPlace
}
