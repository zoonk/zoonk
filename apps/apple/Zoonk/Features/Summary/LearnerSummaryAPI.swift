import Foundation

struct LearnerSummary: Equatable, Sendable {
  let activeGoalID: String?
  var analytics: LearnerAnalytics
  let buddy: BuddyLook
  let buddyName: String?
  var goals: [LearnerGoal]
  /// Where the learner says they live; nil when they haven't said.
  var homeCountry: String? = nil
  let identity: LearnerIdentity
  let level: LearnerLevel?
  /// What comes next in the active goal; nil when no stop is free to start.
  var next: LearnerNext? = nil
  /// When the summary changes without a write: the next midnight (the active goal's, or one that
  /// changes a goal's days left), the subscription's next change or the session's end.
  let nextChangeAt: Date
  let places: LearnerPlaces
  let readAt: Date
  let tier: LearnerTier
  let timeZone: String?
  var waitingGoals: [LearnerWaitingGoal] = []
}

/// The active goal's next stop, as what's next for the goal names it.
struct LearnerNext: Equatable, Sendable {
  /// The review they asked for when lessons felt too hard.
  var isEasier = false
  /// Names the stop in the request that starts it.
  let key: String
  let kind: GoalStop.Kind
  let minutes: Int?
  /// A mock's place among the goal's mocks.
  let number: Int?
  let title: String?

  /// Learn's name for it.
  var displayTitle: String {
    GoalStop.name(kind: kind, title: title, number: number, isEasier: isEasier)
  }
}

struct LearnerGoal: Equatable, Identifiable, Sendable {
  /// The chapter of the goal's next lesson in the course it follows; nil until that lesson is
  /// written into a chapter, when `courseLevel` still says where the plan is.
  var courseChapterID: String? = nil
  /// Set only while the goal follows its course, so that course's page offers to continue it.
  var courseID: String? = nil
  var startCourseIDs: [String]? = nil
  /// Which of its exam page's jobs, phases or papers it's for, by name.
  var examJob: String? = nil
  var examJobID: String? = nil

  /// The level of the goal's next lesson in that course, where its page opens the outline.
  var courseLevel: CourseLevel? = nil
  let id: String
  /// Questions are left before its plan is set, so continuing it opens its setup instead of Learn.
  var isSettingUp = false
  let kind: Kind
  /// The language the goal is studied in, which its country picker names countries in.
  let language: String
  /// A flag's code: the goal's country's, else its language's; nil for a goal without one.
  var languageFlag: String? = nil
  let status: Status
  /// `YYYY-MM-DD`, a calendar day.
  let targetDate: String?
  let displayName: String
  /// What the goal is about, which search also matches; screens show `displayName`.
  let title: String
  /// Nil for a goal that isn't a language goal with countries to choose from.
  var variety: LanguageVariety? = nil
  /// Nil for a goal whose language is written one way.
  var scripts: ReadingScripts? = nil
  /// The row its plan shows: the country a learn goal's content is about, or a foreign exam's;
  /// nil for a goal whose content doesn't change by country.
  var contentCountry: ContentCountry? = nil
  /// The country a general goal's lessons take their examples from, shown when the learner lives
  /// elsewhere.
  var examplesCountry: CountryChoice? = nil
  /// The countries a picker for this goal offers first.
  var suggestedCountries: [CountryChoice] = []
  var audience: GoalAudience? = nil
  var rebuild = GoalRebuild.none
  /// The company whose plan it is; nil for a goal of the learner's own.
  var company: GoalCompany? = nil

  func chapterRoute(_ chapterId: String) -> AppRoute {
    kind == .language ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId)
  }

  /// Starting the course opens it. A learner can take two of an exam's jobs, so a start that names
  /// one opens the goal for that job, or the one still asking which.
  func opens(for courseID: String, job: String? = nil) -> Bool {
    status == .active && kind != .explain
      && (startCourseIDs?.contains(courseID) ?? (self.courseID == courseID))
      && (job == nil || examJob == nil || examJob == job)
  }

  /// The goal's name with whose plan it is, which its mark says only by sight.
  var spokenName: String {
    company.map { [displayName, $0.brand.name].joined(separator: ", ") } ?? displayName
  }

  enum Kind: String, Sendable {
    case exam
    case explain
    case language
    case learn
  }

  enum Status: String, Sendable {
    case active
    case archived
    case completed
    case paused
  }
}

struct GoalCompany: Equatable, Sendable {
  let brand: Brand
  /// When the company pays for this goal's lessons again: its month's limit stopped them, so until
  /// then they're on the learner's own plan. Nil at any other time.
  let lessonsBackAt: Date?
}

/// A goal typed with the learner's goals that their plan didn't start, kept so it starts without
/// typing it again.
struct LearnerWaitingGoal: Hashable, Identifiable, Sendable {
  let id: String
  /// POST /goals as it is, with the learner's time zone, starts it.
  let input: Components.Schemas.PathGoalCreateInputOutput
  let locked: Bool
  let displayName: String
  var languageFlag: String? = nil
}

struct LearnerAnalytics: Equatable, Sendable {
  let disabled: Bool
  let goalKind: LearnerGoal.Kind?
  let plan: String
  /// The number of the stage the goal's plan is in.
  let planStage: Int?
  /// Only true lets the app send usage data.
  var usageDataSharing: Bool?
  let username: String?
}

struct LearnerLevel: Equatable, Sendable {
  let belt: ProgressBelt
  let level: Int
}

struct LearnerPlaces: Equatable, Sendable {
  let exam: Bool
  /// The learner has lessons to list for their current selection, including no goal.
  let lessons: Bool
  let mindMaps: Bool
  let mistakes: Bool
  let speaking: Bool
}

struct LearnerIdentity: Equatable, Sendable {
  let isAnonymous: Bool
  let userID: String
}

protocol LearnerSummaryAPIClient {
  func getSummary(token: String) async throws -> LearnerSummary
  func switchGoal(token: String, goalID: String) async throws
  /// False when the goal's language doesn't offer the country.
  func setTargetRegion(token: String, goalID: String, region: String?) async throws -> Bool
  /// The goal's new row, nil when the goal's content doesn't change by country, and its rebuild.
  func setContentCountry(token: String, goalID: String, country: String?) async throws
    -> ContentCountryChange
  /// Only from the learner's tap: runs a failed rebuild again.
  func retryRebuild(token: String, goalID: String) async throws
  func setAudience(token: String, goalID: String, audience: String) async throws
  /// False when the language isn't read in that script.
  func setReadingScript(token: String, language: String, script: ReadingScript) async throws
    -> Bool
}

enum ContentCountryChange: Equatable, Sendable {
  case saved(ContentCountry?, rebuild: GoalRebuild)
  /// Exam and language goals keep theirs.
  case notOffered
}

struct LearnerSummaryAPI: LearnerSummaryAPIClient {
  let clients: APIClientFactory
  /// Choosing whom a plan is for changes it, which can finish a mission.
  var moments: MissionMomentInbox?

  func getSummary(token: String) async throws -> LearnerSummary {
    try await clients.perform(token: token) { client in
      switch try await client.getCurrentUserSummary(
        query: .init(timeZone: TimeZone.current.identifier))
      {
      case .ok(let response):
        return makeLearnerSummary(try response.body.json.summary)
      case .unauthorized:
        throw APIError.unauthorized
      case .badRequest, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func switchGoal(token: String, goalID: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.updateCurrentUserLearningProfile(
        body: .json(.init(activeGoalId: goalID)))
      {
      case .ok:
        return
      case .unauthorized:
        throw APIError.unauthorized
      case .notFound:
        throw APIError.notFound
      case .badRequest, .unprocessableContent, .internalServerError, .undocumented:
        throw APIError.unavailable
      }
    }
  }

  func setTargetRegion(token: String, goalID: String, region: String?) async throws -> Bool {
    try await clients.perform(token: token, sendingNull: ["targetRegion"]) { client in
      switch try await client.updateGoal(
        path: .init(goalId: goalID), body: .json(.init(targetRegion: region)))
      {
      case .ok: return true
      case .unprocessableContent: return false
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func setContentCountry(token: String, goalID: String, country: String?) async throws
    -> ContentCountryChange
  {
    try await clients.perform(token: token, sendingNull: ["contentCountry"]) { client in
      switch try await client.updateGoal(
        path: .init(goalId: goalID), body: .json(.init(contentCountry: country)))
      {
      case .ok(let response):
        let goal = try response.body.json.goal
        return .saved(
          ContentCountry(goal.contentCountry),
          rebuild: GoalRebuild(rawValue: goal.rebuild.rawValue) ?? .none)
      case .unprocessableContent: return .notOffered
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func setAudience(token: String, goalID: String, audience: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.updateOwnLevel(
        path: .init(goalId: goalID),
        body: .json(
          .init(
            audience: .init(rawValue: audience),
            timeZone: TimeZone.current.identifier)))
      {
      case .ok(let response):
        let missions = try response.body.json.onboardingMissions
        await moments?.hear(missions.flatMap { OnboardingMissions($0.value1) })
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }

  func setReadingScript(token: String, language: String, script: ReadingScript) async throws
    -> Bool
  {
    try await clients.perform(token: token) { client in
      switch try await client.setCurrentUserReadingScript(
        path: .init(language: language), body: .json(.init(readingScript: script)))
      {
      case .ok: return true
      case .unprocessableContent: return false
      case .unauthorized: throw APIError.unauthorized
      default: throw APIError.unavailable
      }
    }
  }

  func retryRebuild(token: String, goalID: String) async throws {
    try await clients.perform(token: token) { client in
      switch try await client.createGoalGeneration(path: .init(goalId: goalID)) {
      case .accepted: return
      case .unauthorized: throw APIError.unauthorized
      case .notFound: throw APIError.notFound
      default: throw APIError.unavailable
      }
    }
  }
}

func makeLearnerSummary(_ summary: Components.Schemas.LearnerSummary) -> LearnerSummary {
  LearnerSummary(
    activeGoalID: summary.activeGoalId,
    analytics: LearnerAnalytics(
      disabled: summary.analytics.disabled,
      goalKind: summary.analytics.goal.flatMap { LearnerGoal.Kind(rawValue: $0.kind.rawValue) },
      plan: summary.analytics.plan,
      planStage: summary.analytics.goal?.stage,
      usageDataSharing: summary.analytics.usageDataSharing,
      username: summary.analytics.username),
    buddy: BuddyLook(
      kind: BuddyKind(rawValue: summary.buddy.kind.rawValue) ?? .zu,
      glasses: BuddyGlasses(rawValue: summary.buddy.glasses.rawValue) ?? .round,
      belt: ProgressBelt(rawValue: summary.buddy.beltColor.rawValue) ?? .white,
      energy: summary.buddy.energy, studiedToday: summary.buddy.studiedToday),
    buddyName: summary.buddy.name,
    goals: summary.goals.map { goal in
      LearnerGoal(
        courseChapterID: goal.courseChapterId,
        courseID: goal.courseId,
        startCourseIDs: goal.startCourseIds,
        examJob: goal.examJob, examJobID: goal.examJobId,
        courseLevel: goal.courseLevel.flatMap { CourseLevel(rawValue: $0.rawValue) },
        id: goal.id,
        isSettingUp: goal.isSettingUp,
        kind: LearnerGoal.Kind(rawValue: goal.kind.rawValue) ?? .learn,
        language: goal.language,
        languageFlag: goal.languageFlag,
        status: LearnerGoal.Status(rawValue: goal.status.rawValue) ?? .active,
        targetDate: goal.examDate,
        displayName: goal.displayName, title: goal.title,
        variety: LanguageVariety(
          language: goal.targetLanguage, region: goal.targetRegion, choices: goal.regionChoices),
        scripts: ReadingScripts(
          language: goal.targetLanguage, current: goal.readingScript?.value1,
          choices: goal.scriptChoices),
        contentCountry: ContentCountry(goal.contentCountry),
        examplesCountry: CountryChoice(goal.examplesCountry),
        suggestedCountries: .init(suggested: goal.suggested),
        audience: GoalAudience(goal.audience),
        rebuild: GoalRebuild(rawValue: goal.rebuild.rawValue) ?? .none,
        company: goal.company.map { GoalCompany($0.value1) })
    },
    homeCountry: summary.homeCountry,
    identity: LearnerIdentity(
      isAnonymous: summary.identity.isAnonymous,
      userID: summary.identity.userId),
    level: summary.level.map { level in
      LearnerLevel(
        belt: ProgressBelt(rawValue: level.color.rawValue) ?? .white, level: level.level)
    },
    next: summary.next.flatMap { next in
      GoalStop.Kind(rawValue: next.kind.rawValue).map {
        LearnerNext(
          isEasier: next.easier == true, key: next.key, kind: $0, minutes: next.minutes,
          number: next.number, title: next.title)
      }
    },
    nextChangeAt: dateFromEpochMilliseconds(summary.nextChangeAt),
    places: LearnerPlaces(
      exam: summary.places.exam,
      lessons: summary.places.lessons,
      mindMaps: summary.places.mindMaps,
      mistakes: summary.places.mistakes,
      speaking: summary.places.speaking),
    readAt: dateFromEpochMilliseconds(summary.readAt),
    tier: LearnerTier(rawValue: summary.tier.rawValue) ?? .free,
    timeZone: summary.timeZone,
    waitingGoals: summary.waitingGoals.map { goal in
      LearnerWaitingGoal(
        id: goal.id, input: goal.input.value1, locked: goal.locked, displayName: goal.displayName,
        languageFlag: goal.languageFlag)
    })
}

extension GoalCompany {
  fileprivate init(_ company: Components.Schemas.LearnerSummaryCompany) {
    self.init(
      brand: Brand(
        id: company.slug, slug: company.slug, name: company.name, kind: .company,
        logoURL: company.logo.flatMap(URL.init(string:)),
        color: company.color.flatMap(BrandColor.init(hex:))),
      lessonsBackAt: company.lessonsBackAt.map(dateFromEpochMilliseconds))
  }
}

extension LearnerSummary {
  var followedGoals: [LearnerGoal] {
    goals.filter { $0.kind != .explain && $0.status != .archived }
  }

  var activeFollowedGoals: [LearnerGoal] {
    followedGoals.filter { $0.status == .active }
  }

  var openExplanations: [LearnerGoal] {
    goals.filter { $0.kind == .explain && $0.status != .archived && $0.status != .completed }
  }

  var shownGoal: LearnerGoal? {
    followedGoals.first { $0.id == activeGoalID }
  }
}

func dateFromEpochMilliseconds(_ milliseconds: Int) -> Date {
  Date(timeIntervalSince1970: Double(milliseconds) / 1_000)
}
