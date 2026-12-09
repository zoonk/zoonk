import Foundation

enum TodayContent: Equatable, Sendable {
  case goal(TodayView)
  case noGoal(suggestedGoal: SuggestedGoal?)
  case preparing(goalID: String, displayName: String)
  /// The goal is paused, completed or archived.
  case goalNotActive
}

struct SuggestedGoal: Decodable, Equatable, Sendable {
  /// The course it continues, which starts on its own page.
  let courseId: String?
  let id: String
  let title: String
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
    case suggestedGoal
    case uploadRequest
  }

  /// One of the exam's choices the learner hasn't picked yet; the plan studies none of its options.
  struct ExamChoice: OmittableAPIContent, Equatable, Sendable {
    let group: String
    let options: [GoalPlan.ExamChoice.Option]
    let take: Int
  }

  /// A change to the goal's plan, which the Plan and the Focus test show.
  struct PlanChange: OmittableAPIContent, Equatable, Sendable {
    struct OfficialDate: Decodable, Equatable, Sendable {
      let date: String
    }

    let canApply: Bool
    let canUndo: Bool
    let effect: PlanEffect?
    let examDocument: ExamDocument
    let id: String
    let kind: String
    /// For `testedOut` and `relearn`: the lessons the learner's answers took out of the plan.
    let lessonsSkipped: Int
    let officialDate: OfficialDate?
    let operations: [PlanChangeOperation]
    let quote: PlanChangeQuote
    let reason: String?
    let source: String
    let status: String
    let todaySession: String?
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
  let exam: ExamMoment?
  let examChoice: ExamChoice?
  /// The Focus test's first sitting, while Today suggests it.
  let focusTest: FocusTestSummary.Size?
  let goal: Goal
  /// At most one, until it's answered.
  let insight: MemoryInsight?
  /// The day's missions in this goal.
  let missions: [StudyMission]
  var next: GoalNext
  let notice: Notice?
  /// New lessons the learner asked for (another country or audience) while they're written, or
  /// after writing them stopped; nil when none are owed.
  var rebuild: ContentCountry.Rebuild? = nil
  /// The newest change to the source material the goal follows, in a sentence.
  let sourceChange: String?
  let suggestedGoal: SuggestedGoal?
  let uploadRequest: UploadRequest?
  let week: StudiedWeek

  /// The set's lessons being written now, which Today follows.
  var writingLessonIDs: [String] {
    guard case .set(let next) = next else { return [] }
    return next.set.stops.compactMap { $0.wait == .writing ? $0.lessonId : nil }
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
      let suggestedGoal: SuggestedGoal?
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
