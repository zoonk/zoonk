import SwiftUI

/// The learner's onboarding missions while they last: six missions, one per part of the app, each a
/// few steps core records. `finished` names the missions the write that answered finished, once.
struct OnboardingMissions: Decodable, Hashable, Sendable {
  enum MissionKey: String, OmittableAPIContent, Sendable {
    case firstSteps, studyTools, practice, courses, languages, exams
  }

  enum StepKey: String, OmittableAPIContent, Sendable {
    case goal, personalize, lesson, plan
    case askBuddy, explain, mindMap, saveLesson, upload, editPlan
    case pathPractice, review, mistakes, challenge
    case courseGoal, placement, chapterTest
    case languageGoal, call, pronunciation, levelTest
    case examGoal, focus, mock, essay
  }

  enum State: String, UnknownAPIValue, Sendable {
    case unrecognized
    case open, done, skipped
  }

  enum Blocked: String, UnknownAPIValue, Sendable {
    case unrecognized
    case account, goal, notYet
  }

  /// Where an open step leads; the write it leads to checks again.
  struct Opens: OmittableAPIContent, Hashable, Sendable {
    enum Kind: String, Decodable, Sendable {
      case aboutYou, buddy, chapterTest, examFocus, goal, levelTest, mindMaps, mistakes
      case mockChooser, newGoal, placement, plan, pronunciation, setup, stop, upload
    }

    let kind: Kind
    let goalId: String?
    let stopKey: String?
    let goalKind: String?
  }

  struct Step: OmittableAPIContent, Hashable, Sendable, Identifiable {
    let key: StepKey
    let state: State
    let blockedBy: Blocked?
    let opens: Opens?

    var id: StepKey { key }
    var canOpen: Bool { state == .open && blockedBy == nil && opens != nil }
  }

  struct Mission: OmittableAPIContent, Hashable, Sendable, Identifiable {
    let key: MissionKey
    let state: State
    let done: Int
    let total: Int
    let steps: [Step]

    var id: MissionKey { key }
  }

  struct Next: OmittableAPIContent, Hashable, Sendable {
    let mission: MissionKey
    let step: StepKey
  }

  let finished: [MissionKey]
  let next: Next?
  let missions: [Mission]

  /// The mission Today's row counts and the sheet opens on: the next step's, else the first open.
  var current: Mission? {
    next.flatMap { next in missions.first { $0.key == next.mission } }
      ?? missions.first { $0.state == .open }
  }

  /// Every mission done or skipped: daily missions start tomorrow.
  var areOver: Bool {
    missions.allSatisfy { $0.state != .open }
  }
}

extension OnboardingMissions {
  /// From a generated response's missions.
  init?(_ missions: some Encodable) {
    guard let read = try? PracticeJSON.recode(missions, as: OnboardingMissions.self) else {
      return nil
    }

    self = read
  }
}

extension OnboardingMissions.MissionKey {
  var name: LocalizedStringResource {
    switch self {
    case .firstSteps:
      LocalizedStringResource(
        "First steps", table: "Today", comment: "Onboarding mission: set a goal and start it")
    case .studyTools:
      LocalizedStringResource(
        "Study tools", table: "Today",
        comment: "Onboarding mission: the buddy, explanations, mind maps and more")
    case .practice:
      LocalizedStringResource(
        "practiceMission", defaultValue: "Practice", table: "Today",
        comment: "[mission] Onboarding mission: practice, review and the Trickster")
    case .courses:
      LocalizedStringResource("Courses", table: "Today", comment: "Onboarding mission: courses")
    case .languages:
      LocalizedStringResource(
        "Languages", table: "Today",
        comment: "[language-subject] Onboarding mission: learning a language")
    case .exams:
      LocalizedStringResource("Exams", table: "Today", comment: "Onboarding mission: exams")
    }
  }
}

extension OnboardingMissions.StepKey {
  func name(buddy: String) -> String {
    switch self {
    case .goal:
      String(
        localized: "Set a goal", table: "Onboarding", comment: "The first step of the first mission"
      )
    case .personalize:
      String(localized: OnboardingCopy.personalizeStep)
    case .lesson:
      String(localized: "Finish a lesson", table: "Today", comment: "Onboarding mission step")
    case .plan:
      String(
        localized: "See your plan", table: "Onboarding",
        comment: "The last step of the first mission: the learner's plan")
    case .askBuddy:
      String(
        localized: "Ask \(buddy) a question", table: "Today",
        comment: "Onboarding mission step; the argument is the buddy's name")
    case .explain:
      String(
        localized: "Get a quick explanation", table: "Today",
        comment: "Onboarding mission step: ask a question explained in a few minutes")
    case .mindMap:
      String(localized: "Make a mind map", table: "Today", comment: "Onboarding mission step")
    case .saveLesson:
      String(localized: "Save a lesson", table: "Today", comment: "Onboarding mission step")
    case .upload:
      String(
        localized: "Add your own material", table: "Today",
        comment: "Onboarding mission step: upload notes or a document to a goal")
    case .editPlan:
      String(localized: "Change your plan", table: "Today", comment: "Onboarding mission step")
    case .pathPractice:
      String(
        localized: "Practice what you learned", table: "Today", comment: "Onboarding mission step")
    case .review:
      String(
        localized: "reviewMission", defaultValue: "Review", table: "Today",
        comment: "[mission] Mission: do the day's review")
    case .mistakes:
      String(
        localized: "Revisit your mistakes", table: "Today", comment: "Onboarding mission step")
    case .challenge:
      String(
        localized: "Face the Trickster", table: "Today",
        comment: "Onboarding mission step: a fight with the Trickster, won or lost")
    case .courseGoal:
      String(localized: "Start a course", table: "Today", comment: "Onboarding mission step")
    case .placement:
      String(
        localized: "Check your level", table: "Today",
        comment: "Onboarding mission step: a course's placement test")
    case .chapterTest:
      String(
        localized: "Take a chapter test", table: "Today",
        comment: "Onboarding mission step: test out of a chapter")
    case .languageGoal:
      String(localized: "Start a language", table: "Today", comment: "Onboarding mission step")
    case .call:
      String(
        localized: "Have a conversation", table: "Today",
        comment: "Onboarding mission step: a practice call in the language")
    case .pronunciation:
      String(
        localized: "Practice pronunciation", table: "Today", comment: "Mission: pronunciation")
    case .levelTest:
      String(
        localized: "Check your language level", table: "Today",
        comment: "Onboarding mission step: a language's level test")
    case .examGoal:
      String(localized: "Prepare for an exam", table: "Today", comment: "Onboarding mission step")
    case .focus:
      String(
        localized: "Choose a focus", table: "Today",
        comment: "Onboarding mission step: pick what an exam plan focuses on")
    case .mock:
      String(localized: "Take the mock exam", table: "Today", comment: "Mission: a mock exam")
    case .essay:
      String(
        localized: "Write an essay", table: "Today",
        comment: "Onboarding mission step: an exam's writing")
    }
  }

  /// The closest SF Symbols to main's marks.
  var symbol: String {
    switch self {
    case .goal: "target"
    case .personalize: "slider.horizontal.3"
    case .lesson: "play"
    case .courseGoal: "brain"
    case .plan: "map"
    case .askBuddy: "questionmark.bubble"
    case .explain: "bolt"
    case .mindMap: LearnKind.mindMap.systemImage
    case .saveLesson: "bookmark"
    case .upload: "paperclip"
    case .editPlan: "pencil.line"
    case .pathPractice: LearnKind.practice.systemImage
    case .review: LearnKind.review.systemImage
    case .mistakes: LearnKind.mistakes.systemImage
    case .challenge: LearnKind.challenge.systemImage
    case .placement, .levelTest: "gauge.with.needle"
    case .chapterTest: LearnKind.test.systemImage
    case .languageGoal: "translate"
    case .call: LearnKind.conversation.systemImage
    case .pronunciation: "mic"
    case .examGoal: "graduationcap"
    case .mock: LearnKind.mock.systemImage
    case .focus: "scope"
    case .essay: LearnKind.essay.systemImage
    }
  }
}

extension OnboardingMissions.Step {
  /// Why a step of `mission` can't be done now, in a few words.
  func blockedReason(in mission: OnboardingMissions.MissionKey) -> Text? {
    switch blockedBy {
    case .account:
      Text(
        "With an account", tableName: "Today",
        comment: "Why an onboarding mission step can't be done by a guest")
    case .goal:
      goalReason(in: mission)
    case .notYet:
      Text(
        "After a few lessons", tableName: "Today",
        comment: "Why an onboarding mission step can't be done yet: the plan hasn't reached it")
    case .unrecognized, nil:
      nil
    }
  }

  private func goalReason(in mission: OnboardingMissions.MissionKey) -> Text {
    switch mission {
    case .courses:
      Text(
        "Start a course first", tableName: "Today",
        comment: "Why a Courses mission step can't be done yet: the learner has no course goal")
    case .languages:
      Text(
        "Start a language first", tableName: "Today",
        comment: "Why a Languages mission step can't be done yet: the learner has no language goal")
    case .exams:
      Text(
        "Start an exam first", tableName: "Today",
        comment: "Why an Exams mission step can't be done yet: the learner has no exam goal")
    case .firstSteps, .studyTools, .practice:
      Text(
        "Set a goal first", tableName: "Today",
        comment: "Why an onboarding mission step needs a study goal of any kind")
    }
  }
}

extension AppRouter {
  /// Opens where an onboarding mission's step is done. A stop opens through Today's start.
  func open(
    _ opens: OnboardingMissions.Opens, learner: LearnerSummaryStore, goalSwitch: GoalSwitch
  ) {
    switch opens.kind {
    case .setup:
      if let goalID = opens.goalId { open(.goalSetup(goalId: goalID, tailor: true)) }
    case .aboutYou:
      present(.account(.aboutYou))
    case .plan, .goal, .upload, .chapterTest, .mockChooser:
      guard let goalID = opens.goalId else { return }
      let destination: AppLink = opens.kind == .mockChooser ? .route(.mockChooser) : .tab(.plan)
      goalSwitch.start(goalID, learner: learner, router: self, then: destination)
    case .buddy:
      select(.buddy)
    case .newGoal:
      open(.startGoal())
    case .mindMaps:
      open(.mindMaps())
    case .mistakes:
      open(.mistakes)
    case .placement:
      if let goalID = opens.goalId { open(.placementTest(goalId: goalID)) }
    case .pronunciation:
      open(.pronunciation(goalId: opens.goalId))
    case .levelTest:
      if let goalID = opens.goalId { open(.levelTest(goalId: goalID)) }
    case .examFocus:
      open(.focusTest(goalId: opens.goalId))
    // Today starts a stop.
    case .stop:
      break
    }
  }
}

extension OnboardingMissions.Opens {
  var stop: StopPlace? {
    guard kind == .stop, let goalId, let stopKey else { return nil }
    return StopPlace(goalID: goalId, stopKey: stopKey)
  }
}

struct OnboardingMissionsAPI: Sendable {
  let clients: APIClientFactory

  func skip(_ keys: [String], token: String) async throws -> OnboardingMissions? {
    let body = try PracticeJSON.recode(
      ["keys": keys], as: Components.Schemas.OnboardingMissionSkipsInput.self)
    let output = try await clients.perform(token: token) {
      try await $0.skipOnboardingMissions(body: .json(body))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.onboardingMissions.flatMap { OnboardingMissions($0.value1) }
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }

  func restore(_ key: String, token: String) async throws -> OnboardingMissions? {
    guard
      let path = Operations.RestoreOnboardingMissionSkip.Input.Path.KeyPayload(rawValue: key)
    else { throw APIError.unavailable }

    let output = try await clients.perform(token: token) {
      try await $0.restoreOnboardingMissionSkip(path: .init(key: path))
    }

    switch output {
    case .ok(let response):
      return try response.body.json.onboardingMissions.flatMap { OnboardingMissions($0.value1) }
    case .unauthorized:
      throw APIError.unauthorized
    default:
      throw APIError.unavailable
    }
  }
}

/// Skips and brings back onboarding missions. Today shows the reply at once and reads again.
@MainActor
@Observable
final class OnboardingMissionsStore {
  @ObservationIgnored private let api: OnboardingMissionsAPI
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let today: TodayStore

  init(api: OnboardingMissionsAPI, cache: AppCache, today: TodayStore) {
    self.api = api
    self.cache = cache
    self.today = today
  }

  func skip(_ keys: [String]) async -> Bool {
    await save { [api] in try await api.skip(keys, token: $0) }
  }

  func restore(_ key: String) async -> Bool {
    await save { [api] in try await api.restore(key, token: $0) }
  }

  private func save(_ write: @escaping (String) async throws -> OnboardingMissions?) async -> Bool {
    let result = await cache.mutate(invalidating: [.userProgress]) { identity in
      try await write(identity.bearerToken)
    }

    switch result {
    case .done(let missions):
      today.show(missions)
      return true
    case .failed:
      return false
    case .obsolete:
      return true
    }
  }
}
