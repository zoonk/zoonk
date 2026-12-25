import Foundation
import SwiftUI

/// A plan is an ordered path of lessons: no dates but an exam's, and no time a day.
struct GoalPlan: Decodable, Equatable, Sendable {
  struct Area: Decodable, Equatable, Identifiable, Sendable {
    /// The part of a focused area the learner named; nil when it's focused whole.
    let focusPart: String?
    let focused: Bool
    let name: String
    /// A part of another area, listed under it.
    let partOf: String?
    let pastBasics: Bool
    let reduced: Bool
    let skipped: Bool

    var id: String { name }
  }

  struct Course: Decodable, Equatable, Sendable {
    let brandSlug: String?
    let courseId: String
    let courseSlug: String
    let planChapterCount: Int
    let title: String
  }

  struct ProductCourse: Decodable, Equatable, Sendable {
    struct Chapter: Decodable, Equatable, Sendable {
      let chapterId: String
      let title: String
    }

    let chapters: [Chapter]
    let courseId: String
    let release: CourseRelease
  }

  struct ExamChoice: Decodable, Hashable, Identifiable, Sendable {
    struct Option: Decodable, Equatable, Hashable, Sendable {
      /// The whole pick a candidate who takes this option takes, itself included: itself alone
      /// when it fills every place, or the options it's only taken with. Nil when it combines
      /// with any other, up to `take`.
      let fixedPick: [String]?
      let name: String
      let shortName: String?
    }

    let group: String
    let options: [Option]
    var section: String?
    var unavailable: [String]?
    /// The options picked, in the notice's order; empty until the learner picks, and the plan
    /// leaves the group out.
    let subjects: [String]
    let take: Int

    var id: String { group }
  }

  /// The exam's day: a fact about the exam, never a deadline.
  struct ExamDate: Decodable, Equatable, Sendable {
    /// The exam's day its notice gives, when the learner's date is another.
    struct NoticeDay: Decodable, Equatable, Sendable {
      var dayNumber: Int?
      let date: String
      /// The likely day, while the edition's notice isn't out.
      let estimated: Bool
    }

    /// Nil while nobody knows it.
    let date: String?
    /// The notice is an earlier edition's: the learner's own edition has none out yet.
    let earlierNotice: Bool
    /// The exam's likely day, not a confirmed one.
    let estimated: Bool
    /// The first day of a month the learner named.
    let namedMonth: Bool
    /// The month the learner named has no sitting; the closest ones to switch to.
    let noSitting: ExamView.NoSitting?
    let noticeDay: NoticeDay?
    let over: Bool
    let overAt: Date?
  }

  struct Bases: Decodable, Equatable, Sendable {
    struct Item: Decodable, Equatable, Identifiable, Sendable {
      /// How many lessons each way of studying it holds.
      struct Lessons: Decodable, Equatable, Sendable {
        let deep: Int
        let essential: Int
        let quick: Int

        func count(_ choice: BaseChoice) -> Int {
          switch choice {
          case .deep: deep
          case .essential: essential
          case .quick: quick
          case .skip: 0
          }
        }
      }

      let area: String?
      let choice: BaseChoice
      let choices: [BaseChoice]
      let lessons: Lessons
      let name: String
      let skillId: String
      let studied: Bool

      var id: String { skillId }
    }

    let items: [Item]
  }

  /// A change made to the plan, or one it proposes: what it does in lessons and topics.
  struct Change: Decodable, Equatable, Identifiable, Sendable {
    let canApply: Bool
    let canUndo: Bool
    let effect: PlanEffect?
    let id: String
    let kind: String
    /// Lessons a test or a placement found known.
    let lessonsKnown: Int
    var skippedLessons: [String]?
    let source: String
    let status: String
  }

  struct Steering: Decodable, Equatable, Sendable {
    struct Mocks: Decodable, Equatable, Sendable {
      let cadence: MockCadence
    }

    struct Practice: Decodable, Equatable, Sendable {
      let amount: PracticeAmount
    }

    struct Review: Decodable, Equatable, Sendable {
      let off: Bool
    }

    /// `easier`, `standard` or `harder`.
    let difficultyBias: String
    let lessonsStudied: Int
    /// When mock exams come on their own; nil for a learner without them.
    let mocks: Mocks?
    let practice: Practice
    let review: Review
    /// A language plan's activities left out: `vocabulary`, `listening`, `writing`, `speaking`.
    let skippedActivities: [String]
  }

  struct WrittenPractice: Decodable, Equatable, Sendable {
    struct LessonsBetween: Decodable, Equatable, Sendable {
      let weekly: Int
      let biweekly: Int
    }

    /// A written part's page: where the learner stands in points, how the answers move, and each
    /// first answer.
    struct Subject: Decodable, Equatable, Sendable {
      struct Answer: Decodable, Equatable, Identifiable, Sendable {
        /// How a levels answer went; nil on a points answer.
        struct Criteria: Decodable, Equatable, Sendable {
          let complete: Int
          let total: Int
        }

        struct Rewrite: Decodable, Equatable, Sendable {
          let criteria: Criteria?
          let decimals: Int?
          let range: WritingRange?
        }

        let attemptId: String
        let criteria: Criteria?
        let date: String
        let decimals: Int?
        let latestRewrite: Rewrite?
        /// The question's most points; set with `range`.
        let max: Double?
        let range: WritingRange?
        let taskKey: String
        let title: String

        var id: String { attemptId }
      }

      /// Unknown shares are nil.
      struct Sample: Decodable, Equatable, Sendable {
        let contentShare: Double?
        let date: String
        let errors: Int
        let presentationShare: Double?
      }

      /// What "Write" starts: each task, and whether it's open now, continues an unfinished block
      /// or waits for tomorrow's grades.
      struct WriteAction: Decodable, Equatable, Sendable {
        let availability: WritingAvailability
        let blockId: String?
        let taskKey: String
        let writingTask: WritingTaskName?
      }

      let answers: [Answer]
      /// Set when the whole part waits for an exam choice; a server without write actions says it
      /// only here.
      let availability: WritingAvailability?
      let decimals: Int?
      let minutes: Int?
      let points: WrittenPartPoints
      var tasks: [WrittenTaskFact]?
      let questions: Int?
      /// Nil from a server before it said; then a part measured in points is in points.
      let scale: WritingScale?
      let share: Double?
      let trend: [Sample]
      let writeActions: [WriteAction]?

      /// The unfinished task to continue, if any.
      var unfinished: WriteAction? {
        writeActions?.first { $0.availability == .continue && $0.blockId != nil }
      }

      /// Whether answers can be estimated in points.
      var shownScale: WritingScale {
        scale ?? (points.range != nil || answers.contains { $0.range != nil } ? .points : .levels)
      }

      /// When every task's grading is used up for today, the first day one returns.
      var returnsOn: String? {
        guard let writeActions, !writeActions.isEmpty else { return nil }
        let days = writeActions.compactMap(\.availability.returnsOn)
        return days.count == writeActions.count ? days.min() : nil
      }

      /// The exam choices some tasks wait for, whether every task does, and the one waiting task's
      /// name when the others don't.
      var pendingChoice: (groups: [String], all: Bool, task: String?)? {
        guard let writeActions, !writeActions.isEmpty else {
          return availability?.choiceGroups.map { ($0, true, nil) }
        }

        let waiting = writeActions.filter { $0.availability.choiceGroups != nil }
        let groups = waiting.flatMap { $0.availability.choiceGroups ?? [] }
        guard !groups.isEmpty else { return nil }

        let task = waiting.count == 1 ? waiting.first : nil
        let name = task.map { action in
          WritingLabels.taskName(
            action.writingTask,
            title: points.tasks.first { $0.key == action.taskKey }?.name ?? "")
        }

        return (
          groups.reduce(into: []) { if !$0.contains($1) { $0.append($1) } },
          waiting.count == writeActions.count, name
        )
      }
    }

    /// `weekly`, `biweekly` or `finalWeeks`.
    let cadence: String
    /// The final weeks' first day; nil when the plan has no date or is all final weeks, so
    /// `finalWeeks` isn't offered.
    let finalWeeksFrom: String?
    /// About how many lessons apart each spaced cadence puts the written tests.
    let lessonsBetween: LessonsBetween
    let parts: [String]
    let subjects: [Subject]?

    func subject(for subject: SyllabusSubject) -> Subject? {
      subjects?.first { $0.points.name == subject.writtenPart }
    }
  }

  /// An exam plan built before research read its notice: `reading` while the reveal waits for
  /// it, `usual` once the wait ended without it.
  enum Notice: String, OmittableAPIContent, Sendable {
    case reading
    case usual
  }

  /// The plan's lessons.
  struct Numbers: Decodable, Equatable, Sendable {
    /// Lessons a test or a placement found known.
    let known: Int
    let studied: Int
    /// Every lesson in the plan, the known ones included.
    let total: Int

    var done: Int { known + studied }

    var share: Double { total > 0 ? min(1, Double(done) / Double(total)) : 0 }
  }

  enum State: String, Decodable, Sendable {
    case finished
    case paused
  }

  struct PendingRedo: Decodable, Equatable, Identifiable, Sendable {
    let id: String
    let lessonTitle: String
  }

  /// The Plan's "Skipped" fold: a row per largest whole thing left out, a group opening to its
  /// lessons.
  struct Skipped: Decodable, Equatable, Sendable {
    struct Row: OmittableAPIContent, Equatable, Identifiable, Sendable {
      enum Kind: String, Decodable, Sendable {
        case basic, chapter, lesson, stage, subject
      }

      struct Item: Decodable, Equatable, Identifiable, Sendable {
        let key: String
        let title: String

        var id: String { key }
      }

      let items: [Item]
      let key: String
      let kind: Kind
      let lessons: Int
      /// A whole stage's number, which names it where it has no title.
      let number: Int?
      let title: String?

      var id: String { key }
      var name: String { title ?? PathStage.name(number ?? 0) }
    }

    let lessons: Int
    let rows: [Row]
  }

  /// What a plan's paid parts need.
  struct Access: Decodable, Equatable, Sendable {
    /// Language goals only: whether the plan's calls need a subscription; nil for other goals.
    let callsRequirePlus: Bool?
  }

  let access: Access?
  let areas: [Area]
  let bases: Bases?
  let buddyProposals: [Components.Schemas.PlanChange]?
  let changes: [Change]
  let course: Course?
  let examChoices: [ExamChoice]
  /// Nil for a goal that isn't an exam.
  let examDate: ExamDate?
  let examDocument: ExamDocument
  /// The exam has an official guide or the learner's material, so optional study is "Not in the
  /// official guide" rather than "Optional".
  let hasNotice: Bool?
  /// An exam goal's Focus test; nil for other goals.
  var focusTest: FocusTestSummary?
  /// A learn or language goal's test of what the learner already knows; nil for others.
  var placementTest: PlanPlacementTest?
  let goalId: String
  /// The learner chose to go on with the plan after the exam.
  let keepsStudying: Bool
  /// A language goal's level the course goes up to and the aims to change it to; nil for others.
  let languageAim: LanguageAimView?
  /// A language goal's focus (`conversation` or `balanced`), changed with `setLanguageFocus`; nil
  /// for goals that can't have one, which hides the choice.
  var languageFocus: LanguageFocus?
  /// Where a finished goal goes on; nil until it's finished.
  let next: NextLevelOffer?
  let notice: Notice?
  let numbers: Numbers
  let pendingRedos: [PendingRedo]
  let planId: String
  let productCourses: [ProductCourse]?
  let ready: Bool
  /// False when the plan has no link, such as one from a course a company keeps for its team. Nil
  /// from an API whose every plan has one.
  let shareable: Bool?
  /// What the learner skipped and what a test found known, each row with Add back.
  let skipped: Skipped
  /// The whole plan in order.
  let stages: [PlanStage]
  let state: State?
  let steering: Steering
  let writtenPractice: WrittenPractice?

  var libraryCourse: Course? {
    guard let course, course.brandSlug != nil, course.planChapterCount > 0 else {
      return nil
    }

    return course
  }

  /// The learner's own day, for the few dates the plan still shows (an exam's).
  var today: String { PlanDate.today() }

  /// What the optional study's offer says it is.
  var extraLabel: String {
    examExtraLabel(hasNotice: hasNotice ?? true, document: examDocument)
  }

  var nextChapter: PlanChapter? {
    stages.lazy.flatMap(\.chapters).first { $0.state == .current }
  }

  func isExamOver(at now: Date) -> Bool {
    guard state == nil, !keepsStudying, let examDate else { return false }
    return examDate.over || examDate.overAt.map { $0 <= now } == true
  }
}

/// One numbered stage of the plan: a few chapters' lessons and what ends them.
struct PlanStage: Decodable, Equatable, Identifiable, Sendable {
  enum State: String, Decodable, Sendable {
    case current
    case done
    case upcoming
  }

  let chapters: [PlanChapter]
  /// Nil when a test found all of it known.
  let end: PathStageEnd?
  /// Studied or known.
  let lessonsDone: Int
  /// Of `lessonsDone`, the ones a test showed the learner already knew; nil when none.
  var lessonsKnown: Int?
  let lessonsTotal: Int
  /// Its place in the plan, from 1.
  let number: Int
  let state: State

  var id: Int { number }

  /// How a done stage is over: studied, or known before it was studied. Main's `getStageOver`.
  enum Over {
    case done
    case known
  }

  var over: Over? {
    guard state == .done else { return nil }
    return lessonsKnown == lessonsTotal ? .known : .done
  }

  /// Spoken on a done stage, or a fold of them: skipped when a test found it known.
  static func spokenOver(_ over: Over?) -> String {
    switch over {
    case .known:
      String(
        localized: "phaseSkipped", defaultValue: "Skipped", table: "Plan",
        comment:
          "[stage-status] Spoken on a stage of the plan whose lessons a test showed the learner already knew"
      )
    case .done:
      String(
        localized: "phaseDone", defaultValue: "Done", table: "Plan",
        comment: "[completion-status] Spoken on a phase the learner finished")
    case nil:
      ""
    }
  }

  enum Progress {
    case finished
    case started
    case notStarted
  }

  var progress: Progress {
    if state == .done {
      return .finished
    }

    return state == .current || lessonsDone > 0 ? .started : .notStarted
  }

  static func name(_ number: Int) -> String { PathStage.name(number) }

  var name: String { Self.name(number) }

  var path: PathStage {
    PathStage(end: end, lessonsDone: lessonsDone, lessonsTotal: lessonsTotal, number: number)
  }
}

struct PlanChapter: Decodable, Equatable, Identifiable, Sendable {
  enum State: String, Decodable, Sendable {
    case current
    case done
    case upcoming
  }

  /// A lesson of the current chapter: done, known, the one that comes next, still to come, or not
  /// written yet.
  enum Cell: String, Decodable, Sendable {
    case done
    case known
    case next
    case todo
    case writing
  }

  /// The current chapter's lessons in order; nil for every other chapter.
  let cells: [Cell]?
  /// What closes the chapter's blocks in this stage, in path order.
  let closers: [PathStageEnd]
  /// Nil for lessons still being written: they have no page yet.
  let chapterId: String?
  /// Not outlined yet, after the blocks the plan outlines ahead: an outline the learner can ask for.
  let far: Bool
  /// Unique in the plan: a chapter whose lessons sit in two stages is listed in both.
  let key: String
  let lessonsDone: Int
  /// Of those done, the ones a test found known.
  var lessonsKnown: Int?
  let lessonsTotal: Int
  let skillId: String?
  /// Skills placement tested out before their lessons were written, named by the row instead of
  /// its course.
  let skills: [String]
  let state: State
  /// An exam's subject the chapter belongs to.
  var subject: String?
  let title: String
  /// The call that ends a language's unit, for a learner with Plus.
  var unitCall: PlanUnitCall?
  let writing: Bool

  var id: String { key }

  var isSkipped: Bool { !skills.isEmpty || (lessonsTotal > 0 && lessonsKnown == lessonsTotal) }
}

/// A unit's call on the Plan: tappable only while a study day holds its block.
struct PlanUnitCall: Decodable, Equatable, Sendable {
  enum State: String, Decodable, Sendable {
    case done
    case skipped
    case todo
  }

  struct Block: Decodable, Equatable, Sendable {
    let blockId: String
    let sessionId: String
  }

  let minutes: Int
  let state: State
  let planItemId: String?
  /// Who the learner calls, once the unit's scenario is written.
  let characterName: String?
  let scenarioTitle: String?
  let block: Block?
}

enum BaseChoice: String, Codable, Sendable {
  case deep
  case essential
  case quick
  case skip
}

/// The certificates a finished plan or course level earned, from the goal map.
struct PlanEnd: Decodable, Equatable, Sendable {
  struct Certificates: Decodable, Equatable, Sendable {
    struct Earned: Decodable, Equatable, Sendable {
      let code: String
      /// Earned without a subscription.
      let locked: Bool
    }

    struct Unclaimed: Decodable, Equatable, Sendable {
      /// Nil for the plan's own certificate.
      let courseLevel: CourseLevel?
    }

    /// Level order, the plan's last, with a level certified in another goal.
    let earned: [Earned]
    /// Finished levels, or the finished plan, without a certificate yet: the learner claims them.
    let unclaimed: [Unclaimed]
  }

  /// Nil for goals that earn none, and until one is finished.
  let certificates: Certificates?
}

/// How often the exam asks a topic: only `high` is said, as "Asked a lot".
enum TopicFrequency: String, OmittableAPIContent, Sendable {
  case high, low, medium
}

struct LanguageStanding: Decodable, Equatable, Sendable {
  struct Level: OmittableAPIContent, Equatable, Sendable {
    enum Skill: String, Decodable, Sendable {
      case listening, reading, speaking, writing
    }

    enum Trend: String, OmittableAPIContent, Sendable {
      case down, same, up
    }

    let label: String
    let score: Double
    let skill: Skill
    let trend: Trend?
  }

  struct Target: Decodable, Equatable, Sendable {
    let label: String
    let score: Double
  }

  struct PlanLevel: Decodable, Equatable, Sendable {
    let label: String
  }

  struct Goal: Decodable, Equatable, Sendable {
    let id: String
    let targetLanguage: String
  }

  struct Ability: Decodable, Equatable, Sendable {
    let done: Bool
    let text: String
  }

  let canDo: [Ability]
  let goal: Goal
  let level: PlanLevel?
  let levels: [Level]
  let speaking: LanguageTodayView.Speaking?
  let speakingMock: ExamView.SpeakingMock?
  let speakingMockPaused: Bool
  let target: Target?
}

struct LanguageUnitsOverview: Decodable, Equatable, Sendable {
  /// First in the sessions while `pending`.
  struct Alphabet: Decodable, Equatable, Sendable {
    let lessonId: String
    let pending: Bool
    let title: String
  }

  let alphabet: Alphabet?
}

/// The lessons of a topic past the weeks the plan writes ahead, outlined when the learner asks.
struct SkillOutline: Decodable, Equatable, Sendable {
  struct Chapter: Decodable, Equatable, Identifiable, Sendable {
    let chapterId: String
    let title: String

    var id: String { chapterId }
  }

  /// `available` (a tap outlines it), `writing` or `ready`.
  let status: String
  let chapters: [Chapter]
}

/// Returning to the Plan asks the cheap `getPlanChangedSince` before reading the expensive plan
/// again.
struct PlanRead: Equatable, Sendable {
  var plan: GoalPlan
  let readAt: Date
}

struct GoalSyllabus: Decodable, Equatable, Sendable {
  struct Goal: Decodable, Equatable, Sendable {
    let kind: String
  }

  struct Lessons: Decodable, Equatable, Sendable {
    let done: Int
    let known: Int
    let total: Int
  }

  struct SharedExam: Decodable, Equatable, Sendable {
    let goalId: String
    let name: String
  }

  /// Where the subjects' `questions` come from when the notice gives none.
  struct QuestionsSource: Decodable, Equatable, Sendable {
    let edition: String?
    let url: String
  }

  /// How the learner's course weighs the exam's parts at their institution, which the plan's time
  /// follows.
  struct CourseWeights: Decodable, Equatable, Sendable {
    struct Part: Decodable, Equatable, Sendable {
      let name: String
      let weight: Double
    }

    struct Source: Decodable, Equatable, Sendable {
      let url: String
    }

    let course: String
    let institution: String
    let source: Source?
    let subjects: [Part]
  }

  let courseWeights: CourseWeights?

  let examDocument: ExamDocument
  let fromMaterial: Bool
  let goal: Goal
  let hasNotice: Bool?
  /// `notice` (an exam's own subjects) or `modules`.
  let kind: String
  let lessons: Lessons
  let questionsSource: QuestionsSource?
  /// The learner's other exams whose plans teach some of these subjects with the same lessons.
  let sharedExams: [SharedExam]
  let subjects: [SyllabusSubject]
  let topicCount: Int
  /// The plan says which skills teach which topic, so topics have a status.
  let topicsMapped: Bool
  /// An exam's written parts: their points, trend and past answers.
  let writtenPractice: GoalPlan.WrittenPractice?

  /// Core's `hasSubjectPages`: a language keeps its path; an exam's notice, or more than one
  /// module, has subjects.
  var hasSubjectPages: Bool {
    goal.kind != "language" && (kind == "notice" || subjects.count > 1)
  }

  /// Main's `getPlanTopics`: the topics an exam's Plan counts, in its subjects' footer and on each
  /// subject's page. Nil when the plan doesn't say which lessons teach them.
  var studyCounts: StudyCounts? {
    guard topicsMapped, topicCount > 0 else { return nil }

    return StudyCounts(
      unit: .topics, studied: subjects.reduce(0) { $0 + ($1.topicsStudied ?? 0) },
      known: subjects.reduce(0) { $0 + ($1.topicsKnown ?? 0) }, total: topicCount)
  }

  struct SubjectGroup: Identifiable {
    /// The exam's optional study, after the subjects it tests.
    let extra: Bool
    let name: String?
    let subjects: [SyllabusSubject]

    var id: String { extra ? "extra" : "notice:\(name ?? "")" }
  }

  /// Main's `groupSubjects`: the subjects with no group first, so none reads as part of the group
  /// above it, then the notice's groups in its order or one run of modules, then the optional study.
  func subjectGroups(pending: [String]) -> [SubjectGroup] {
    let modules = kind != "notice"

    func key(_ subject: SyllabusSubject) -> String? {
      subject.isExtra ? nil : modules ? "" : (subject.group ?? "")
    }

    var keys: [String?] = []

    for subject in subjects where !keys.contains(key(subject)) {
      keys.append(key(subject))
    }

    for section in pending where !keys.contains(section) { keys.append(section) }

    let ungrouped = keys.filter { $0 == "" }
    let named = keys.filter { $0 != nil && $0 != "" }

    return (ungrouped + named + keys.filter { $0 == nil }).map { groupKey in
      let inGroup = subjects.filter { key($0) == groupKey }
      return SubjectGroup(
        extra: groupKey == nil, name: groupKey.flatMap { $0.isEmpty ? nil : $0 }, subjects: inGroup)
    }
  }

  /// What the optional study's group, subject page and lessons say it is.
  var extraLabel: String {
    examExtraLabel(hasNotice: hasNotice ?? true, document: examDocument)
  }

  func sharedExams(of subject: SyllabusSubject) -> [SharedExam] {
    sharedExams.filter { subject.sharedWith.contains($0.goalId) }
  }
}

struct SyllabusSubject: Decodable, Equatable, Identifiable, Sendable {
  struct Chapter: Decodable, Equatable, Identifiable, Sendable {
    let chapterId: String?
    let far: Bool
    let known: Bool
    let lessonsDone: Int
    let lessonsTotal: Int
    /// A topic's lessons while they aren't written yet; nil for a chapter, or when the count isn't
    /// known.
    let plannedLessons: Int?
    let position: Int
    let skillId: String?
    let state: PlanChapter.State
    let title: String
    let writing: Bool

    var id: String { chapterId ?? skillId ?? "\(position)" }
  }

  struct DisplayWeight: OmittableAPIContent, Equatable, Sendable {
    enum Basis: String, Decodable, Sendable {
      case assumed
      case stated
    }

    let basis: Basis
    let percent: Int
    let share: Double
  }

  struct Mastery: Decodable, Equatable, Sendable {
    let answered: Int
    let correct: Int
  }

  /// Where how often the exam asks its topics comes from: `basis` says what the source counted.
  struct TopicFrequencySource: Decodable, Equatable, Sendable {
    let basis: String
    let url: String
  }

  struct Topic: Decodable, Equatable, Identifiable, Sendable {
    let chapters: [Chapter]
    /// `high` reads "Appears a lot".
    let frequency: TopicFrequency?
    let heading: String?
    let name: String
    let notPlannedReason: String?
    /// `studied`, `known`, `inProgress`, `toStudy` or `notPlanned`; nil when the plan doesn't map
    /// topics.
    let status: String?

    var id: String { (heading ?? "") + "/" + name }
  }

  /// The plan's areas it gathers, as plan changes name them.
  let areas: [String]
  let chapters: [Chapter]
  /// What it would teach, by its skills' names, while it's out of the plan with no topics or
  /// chapters to say it; empty otherwise.
  let covers: [String]
  let displayWeight: DisplayWeight?
  /// Set on the exam's optional study, such as its strategy, which the exam doesn't test.
  let extra: Bool?
  /// The notice's group the subject is listed under, if it groups them.
  let group: String?
  let key: String
  let lessonsDone: Int
  let lessonsKnown: Int
  let lessonsTotal: Int
  let mastery: Mastery?
  /// The notice's skills matrix for it, word for word, when its topics are the contents the matrix
  /// is paired with (ENEM's competencies and abilities); empty otherwise.
  let matrix: [String]
  let name: String
  let notPlannedReason: String?
  let preparation: Double?
  let qualifyingParts: [QualifyingPart]?
  let questions: Int?
  /// Its share of the final score.
  let share: Double?
  /// Goal ids from the syllabus's `sharedExams`.
  let sharedWith: [String]
  let shortName: String
  let source: String
  let topicFrequencySource: TopicFrequencySource?
  let topics: [Topic]
  let topicsKnown: Int?
  let topicsStudied: Int?
  let writtenPart: String?

  var id: String { key }

  var isExtra: Bool { extra == true }

  var lessonShare: Double {
    lessonsTotal > 0 ? Double(lessonsDone + lessonsKnown) / Double(lessonsTotal) : 0
  }

  /// Main's `getCoverage`: its lessons studied, those the learner already knew and the new ones.
  var coverage: CoverageLegend.Shares {
    guard lessonsTotal > 0 else {
      return .init(studied: 0, known: 0, new: 1)
    }

    let studied = min(1, Double(lessonsDone) / Double(lessonsTotal))
    let known = min(1 - studied, Double(lessonsKnown) / Double(lessonsTotal))
    return .init(studied: studied, known: known, new: max(0, 1 - studied - known))
  }
}

extension Array where Element == SyllabusSubject.Chapter {
  var doneChapters: [Element] { filter { $0.state == .done } }
}

/// What the learner studied and what they already knew, each of the same whole.
struct StudyCounts: Equatable, Sendable {
  enum Unit { case lessons, topics }

  let unit: Unit
  let studied: Int
  let known: Int
  let total: Int
}

struct GoalStanding: Decodable, Equatable, Sendable {
  struct Preparation: Decodable, Equatable, Sendable {
    /// The practice tests preparation counts: `fullReviews` for a learner without mock exams,
    /// whose day calls them "Review".
    struct Parts: Decodable, Equatable, Sendable {
      struct Coverage: Decodable, Equatable, Sendable {
        let studiedSkills: Int
        let totalSkills: Int
      }

      struct Mastery: Decodable, Equatable, Sendable {
        let answered: Int
        let correct: Int
        let value: Double?
      }

      struct Mocks: Decodable, Equatable, Sendable {
        let kind: String
        let taken: Int

        /// An exam's first mock exam, or first review of every topic, is still to come.
        var holdsBackPreparation: Bool { kind != "weeklyChallenges" && taken == 0 }
      }

      struct Retention: Decodable, Equatable, Sendable {
        let value: Double?
      }

      let coverage: Coverage
      let mastery: Mastery
      let mocks: Mocks
      let retention: Retention
    }

    struct Skills: Decodable, Equatable, Sendable {
      let fading: Int
    }

    struct Estimate: Decodable, Equatable, Sendable {
      let mocks: Int
      let low: Double
      let high: Double
      let scale: String
    }

    let components: Parts
    let estimatedScore: Estimate?
    /// `false` when the goal prepares only part of its exam, so no mock brings an estimate.
    var estimatesScore: Bool? = nil
    let skills: Skills
    let writtenProjection: WrittenProjection?
    let value: Double

    /// An estimated score, once there is one, comes before the study progress.
    var leadsWithScore: Bool {
      estimatedScore != nil || writtenProjection?.objective != nil
        || writtenProjection?.parts.contains { $0.range != nil } == true
    }
  }

  struct StillNeeded: Decodable, Equatable, Sendable {
    let left: Int
  }

  let preparation: Preparation?
  let stillNeeded: StillNeeded
}

/// Read and shown in UTC, so the day never moves with the device's zone. Every day shown in words
/// goes through here: a day in another year names it, one in this year doesn't (main's rule).
enum PlanDate {
  private static let calendar: Calendar = {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .gmt
    return calendar
  }()

  static func date(_ isoDate: String) -> Date? {
    let parts = isoDate.split(separator: "-").compactMap { Int($0) }

    guard parts.count == 3 else {
      return nil
    }

    return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
  }

  static func days(from start: String, to end: String) -> Int {
    guard let start = date(start), let end = date(end) else {
      return 0
    }

    return calendar.dateComponents([.day], from: start, to: end).day ?? 0
  }

  /// A calendar day by its place on the screen (main's `getIsoDateOptions`): a data row's "Nov 20",
  /// a sentence's "November 20", a month, or a weekday's name; with its weekday before it when
  /// asked, and its year in another year than `today`'s, or as `year` says.
  static func format(
    _ isoDate: String, _ role: DateRole = .row, today: String, weekday: Bool = false,
    year: DateYear = .inAnotherYear
  ) -> String {
    guard let date = date(isoDate) else {
      return isoDate
    }

    var style = role.style(weekday: weekday)

    if role != .weekday,
      year == .always || (year == .inAnotherYear && inAnotherYear(isoDate, today: today))
    {
      style = style.year()
    }

    return date.formatted(style)
  }

  /// An instant's day in the learner's zone, by role, with its year when that day isn't in this
  /// year (main's `useFormatMomentDate`).
  static func moment(
    _ moment: Date, _ role: DateRole = .row, weekday: Bool = false,
    year: DateYear = .inAnotherYear, now: Date = .now, timeZone: TimeZone = .current,
    locale: Locale = .appLanguage
  ) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timeZone
    let anotherYear =
      calendar.component(.year, from: moment) != calendar.component(.year, from: now)
    var style = role.style(weekday: weekday, timeZone: timeZone, locale: locale)

    if role != .weekday, year == .always || (year == .inAnotherYear && anotherYear) {
      style = style.year()
    }

    return moment.formatted(style)
  }

  /// "Nov 20", with the year when it isn't this year's, as main's plan dates.
  static func text(
    _ isoDate: String, today: String, month: Bool = false, weekday: Bool = false
  ) -> String {
    text(isoDate, today: today, grain: month ? .month : .day, weekday: weekday)
  }

  /// "Nov 20", "Nov 2027" or "2031", a day with its year when it isn't this year's (main's
  /// `useFormatPlanDate`): an estimate names only what it can tell.
  static func text(
    _ isoDate: String, today: String, grain: DateGrain, weekday: Bool = false
  ) -> String {
    switch grain {
    case .day: format(isoDate, .row, today: today, weekday: weekday)
    case .month: format(isoDate, .rowMonth, today: today, year: .always)
    case .year: format(isoDate, .year, today: today, year: .never)
    }
  }

  /// Main's "long" date: "May 5", with the year when it isn't this year's.
  static func longDay(_ isoDate: String, today: String) -> String {
    format(isoDate, .sentence, today: today)
  }

  /// The learner's own calendar day, for a screen whose response carries no `today`.
  static func today(_ now: Date = .now, in timeZone: TimeZone = .current) -> String {
    LessonTodayChoices.day(of: now, in: timeZone)
  }

  /// A moment's day in the learner's zone, such as when a mock was finished: `style` without the
  /// year, which it gets when the day isn't in this year (main's `useFormatMomentDay`).
  static func momentDay(
    _ moment: Date, style: Date.FormatStyle = .dateTime.month(.abbreviated).day(),
    now: Date = .now, calendar: Calendar = .current
  ) -> String {
    let thisYear = calendar.component(.year, from: moment) == calendar.component(.year, from: now)
    return moment.formatted((thisYear ? style : style.year()).locale(.appLanguage))
  }

  /// A chart's axis (main's `axis` role): the day in figures ("3/28", "28/03"), so it fits under a
  /// column in any language, and its year apart once it isn't the learner's year today, for a line
  /// of its own. `timeZone` reads the day (GMT for a stored calendar day); today is the learner's.
  static func axis(
    _ date: Date, timeZone: TimeZone = .current, now: Date = .now, locale: Locale = .appLanguage
  ) -> (day: String, year: String?) {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timeZone
    var learner = Calendar(identifier: .gregorian)
    learner.timeZone = .current
    let style = Date.FormatStyle(locale: locale, timeZone: timeZone)
    let thisYear = calendar.component(.year, from: date) == learner.component(.year, from: now)
    return (
      date.formatted(style.day().month(.defaultDigits)),
      thisYear ? nil : date.formatted(style.year())
    )
  }

  /// "November", with the year when it isn't this year's.
  static func monthText(_ isoDate: String, today: String) -> String {
    format(isoDate, .sentenceMonth, today: today)
  }

  private static func inAnotherYear(_ isoDate: String, today: String) -> Bool {
    isoDate.prefix(4) != today.prefix(4)
  }

  /// For a day picked in a GMT calendar.
  static func isoDate(_ date: Date) -> String {
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  static func longText(_ isoDate: String, month: Bool = false) -> String {
    format(isoDate, month ? .sentenceMonth : .sentence, today: isoDate, year: .always)
  }

  /// A wall-clock time in the app's language, such as "7:30 AM" or "19:05".
  static func timeOfDay(minutes: Int, locale: Locale = .appLanguage) -> String {
    let time = calendar.date(
      from: DateComponents(year: 2000, month: 1, day: 1, hour: minutes / 60, minute: minutes % 60))

    return (time ?? .distantPast).formatted(
      Date.FormatStyle(date: .omitted, time: .shortened, locale: locale, timeZone: .gmt)
    ).withFullSpaces
  }

  /// An instant's time of day in the learner's zone, written in the app's language.
  static func timeOfDay(_ moment: Date, in timeZone: TimeZone = .current) -> String {
    moment.formatted(
      Date.FormatStyle(date: .omitted, time: .shortened, locale: .appLanguage, timeZone: timeZone)
    ).withFullSpaces
  }

  /// "07:30": a time of day as the server reads and writes it, never shown.
  static func wireTime(minutes: Int) -> String {
    String(format: "%02d:%02d", minutes / 60, minutes % 60)
  }

  /// A zone named in the app's language, as in "Brasília Time".
  static func zoneName(_ identifier: String) -> String? {
    TimeZone(identifier: identifier)?.localizedName(for: .generic, locale: .appLanguage)
  }

  /// "0:52", or "1:02:05" from an hour: a clock of minutes and seconds (main's `formatClock`).
  static func clock(seconds: Int) -> String {
    let seconds = max(seconds, 0)
    return Duration.seconds(seconds).formatted(
      .time(pattern: seconds >= 3600 ? .hourMinuteSecond : .minuteSecond).locale(.appLanguage))
  }

  /// A month and its year, for a screen that sets the year apart (main's `getMonthYearParts`): "Jul
  /// 2027", with the year as the language writes it alone ("2027", "2027년", "2027年"), its gap,
  /// and any word that joins the month to it ("dez. de 2027") as `year`.
  static func monthAndYear(_ isoDate: String, locale: Locale = .appLanguage) -> (
    text: String, year: Range<String.Index>?
  ) {
    withYear(isoDate, role: .rowMonth, locale: locale)
  }

  /// A day and its year, as main's `useDayYearParts` sets them apart: a year written last drops
  /// what joins it ("Nov 14" "2027"), one written first keeps its own ("2027年" "11月14日").
  static func dayAndYear(_ isoDate: String, locale: Locale = .appLanguage) -> (
    text: String, year: Range<String.Index>?
  ) {
    guard let date = date(isoDate) else {
      return (isoDate, nil)
    }

    let dayStyle = DateRole.row.style(weekday: false, locale: locale)
    let full = date.formatted(dayStyle.year())
    let year = date.formatted(DateRole.year.style(weekday: false, locale: locale))

    guard let found = full.range(of: year) else {
      return (full, nil)
    }

    if found.lowerBound == full.startIndex {
      return withYear(isoDate, role: .row, locale: locale)
    }

    let text = "\(date.formatted(dayStyle)) \(year)"
    return (text, text.range(of: year, options: .backwards))
  }

  private static func withYear(_ isoDate: String, role: DateRole, locale: Locale) -> (
    text: String, year: Range<String.Index>?
  ) {
    guard let date = date(isoDate) else {
      return (isoDate, nil)
    }

    let monthStyle = role.style(weekday: false, locale: locale)
    let text = date.formatted(monthStyle.year())
    let year = date.formatted(DateRole.year.style(weekday: false, locale: locale))

    guard let found = text.range(of: year) else {
      return (text, nil)
    }

    var start = found.lowerBound
    var end = found.upperBound

    while start > text.startIndex, text[text.index(before: start)].isWhitespace {
      start = text.index(before: start)
    }

    while end < text.endIndex, text[end].isWhitespace {
      end = text.index(after: end)
    }

    let month = date.formatted(monthStyle)
    let beforeYear = text[..<start]

    if beforeYear.hasPrefix(month) {
      let joining = beforeYear.dropFirst(month.count)
      let word = joining.drop(while: \.isWhitespace)

      if joining.first?.isWhitespace == true, !word.isEmpty, word.allSatisfy(\.isLetter) {
        start = joining.startIndex
      }
    }

    return (text, start..<end)
  }

  /// A clock counting down to `deadline`, which the system keeps current.
  static func countdown(to deadline: Date, from start: Date = .now) -> Text {
    Text(timerInterval: start...max(deadline, start), countsDown: true)
  }

  /// A clock counting up from `start`, which the system keeps current, stopping at `end`.
  static func stopwatch(from start: Date, to end: Date) -> Text {
    Text(timerInterval: start...max(end, start), countsDown: false)
  }

  /// A length to the second, where a rounded one would be wrong, such as an exam's preparation
  /// time: "1 min, 30 sec".
  static func exactDuration(seconds: Int) -> String {
    Duration.seconds(max(seconds, 0)).formatted(
      .units(allowed: [.hours, .minutes, .seconds], width: .abbreviated).locale(.appLanguage))
  }

  /// "Monday".
  static func weekdayName(_ isoDate: String) -> String {
    format(isoDate, .weekday, today: isoDate)
  }

  /// A weekday's name from its number, Sunday 0: "Tuesday", or "Tue" when `short` (main's
  /// `formatWeekdayName`), or "T" when `narrow`. A `label` starts with a capital, as a control's name
  /// does in every language; inside a sentence it's written as the language writes it there.
  static func weekdayName(
    number: Int, short: Bool = false, narrow: Bool = false, label: Bool = false,
    locale: Locale = .appLanguage
  ) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.locale = locale
    let symbols =
      narrow
      ? calendar.veryShortStandaloneWeekdaySymbols
      : label
        ? (short ? calendar.shortStandaloneWeekdaySymbols : calendar.standaloneWeekdaySymbols)
        : (short ? calendar.shortWeekdaySymbols : calendar.weekdaySymbols)
    let name = symbols[((number % 7) + 7) % 7]
    return label ? name.labelCased(locale) : name
  }

  static func hour(_ hour: Double, locale: Locale = .appLanguage) -> String {
    Date(timeIntervalSince1970: hour * 3600).formatted(
      Date.FormatStyle(locale: locale, timeZone: .gmt).hour()
    ).withFullSpaces
  }

  /// A span of whole hours in the locale's clock: "06–12", or on a 12-hour clock each end as the
  /// language writes an hour ("6 AM–12 PM", "오전 6시–오후 12시"), kept whole so a narrow column
  /// wraps the span after its dash.
  static func hourRange(from start: Int, to end: Int, locale: Locale = .appLanguage)
    -> String
  {
    let clockFormat = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: locale) ?? "H"

    guard clockFormat.contains("a") else {
      let hours = IntegerFormatStyle<Int>.number.precision(.integerLength(2)).locale(locale)
      return "\(start.formatted(hours))–\(end.formatted(hours))"
    }

    let formatter = DateFormatter()
    formatter.locale = locale
    formatter.timeZone = .gmt
    formatter.dateFormat = clockFormat

    return [start, end].map { hour in
      formatter.string(from: Date(timeIntervalSince1970: Double(hour) * 3600))
        .replacing(/\s/, with: "\u{00A0}")
    }.joined(separator: "–")
  }

  /// "M": a weekday's letter, as a week row draws it.
  static func weekdayLetter(_ isoDate: String) -> String {
    date(isoDate)?.formatted(
      Date.FormatStyle(locale: .appLanguage, timeZone: .gmt).weekday(.narrow))
      ?? ""
  }

  static func weekday(_ isoDate: String) -> String {
    date(isoDate)?
      .formatted(Date.FormatStyle(locale: .appLanguage, timeZone: .gmt).weekday(.abbreviated)) ?? ""
  }

  static func leaf(
    _ isoDate: String, today: String? = nil
  ) -> (month: String, day: String, weekday: String, year: String?) {
    guard let date = date(isoDate) else {
      return ("", "", "", nil)
    }

    let style = Date.FormatStyle(locale: .appLanguage, timeZone: .gmt)
    return (
      date.formatted(style.month(.abbreviated)).uppercased(),
      date.formatted(style.day()),
      date.formatted(style.weekday(.abbreviated)),
      today.flatMap { inAnotherYear(isoDate, today: $0) ? date.formatted(style.year()) : nil }
    )
  }

  /// "2027": the year of a moment, in the learner's time zone.
  static func year(_ moment: Date) -> String {
    moment.formatted(.dateTime.year().locale(.appLanguage))
  }
}

/// Where a date sits on the screen (main's `DateRole`), so a screen asks by role and every screen
/// writes the date one way.
enum DateRole {
  /// A data row or a facts line: "Nov 20".
  case row
  /// A month in a row: "Nov".
  case rowMonth
  /// A date inside a sentence: "November 20".
  case sentence
  /// A month inside a sentence: "November".
  case sentenceMonth
  /// A weekday's name: "Friday".
  case weekday
  /// A year alone: "2031".
  case year

  /// A calendar day is read in UTC, so it never moves with the device's zone; an instant in the
  /// learner's.
  fileprivate func style(
    weekday: Bool, timeZone: TimeZone = .gmt, locale: Locale = .appLanguage
  ) -> Date.FormatStyle {
    let style = Date.FormatStyle(locale: locale, timeZone: timeZone)

    switch self {
    case .row:
      return weekday
        ? style.weekday(.abbreviated).month(.abbreviated).day() : style.month(.abbreviated).day()
    case .rowMonth:
      return style.month(.abbreviated)
    case .sentence:
      return weekday ? style.weekday(.wide).month(.wide).day() : style.month(.wide).day()
    case .sentenceMonth:
      return style.month(.wide)
    case .weekday:
      return style.weekday(.wide)
    case .year:
      return style.year()
    }
  }
}

extension String {
  /// Geist draws a time's narrow no-break space almost shut ("7:00PM"); a full one keeps "7:00 PM"
  /// apart, as main shows it.
  fileprivate var withFullSpaces: String {
    replacingOccurrences(of: "\u{202F}", with: "\u{00A0}")
  }
}

/// How finely a date is said: an estimate far away names its month, or only its year.
enum DateGrain {
  case day
  case month
  case year
}

/// Whether a date names its year: by default only in another year than today's (main's rule).
enum DateYear {
  case always
  case inAnotherYear
  case never
}
