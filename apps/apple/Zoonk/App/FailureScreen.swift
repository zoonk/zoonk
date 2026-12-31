import SwiftUI

extension AccountFailure {
  /// What a learner was shown when the failure is on our side, not what they gave or an offline device.
  var shown: ShownFailure? {
    switch self {
    case .passkeyUnavailable, .signIn:
      .signIn
    case .emailCodeDelivery, .passkeyChange, .profileSave, .accountDeletion, .signOut:
      .change
    case .accountMismatch, .appleAccountRequired, .disposableEmail, .expiredCode, .guidedAccess,
      .invalidCode, .lockedCode, .invalidEmail, .nameRefused, .network, .passkeyAlreadyAdded,
      .passkeyDeleted, .passkeyUnconfirmed, .rateLimited, .usernameTaken, .validation:
      nil
    }
  }
}

/// The first segment of main's path for the same screen, so a failure on web and on the app lands in
/// one place when they share a cause.
enum FailureScreen: String, Sendable {
  case activity, ask, buddy
  /// Main's `/b/[brandSlug]`: one brand's page.
  case brand = "b"
  case catalog = "courses"
  case challenge, checkpoint, collection
  case content, conversation, energy, essay, exam,
    explain
  case focusTest = "focus-test"
  case following
  case learn, lessons, level
  case levelTest = "level-test"
  case login
  /// Main's `/m/[code]` and `/map/[slug]`: a map shared by link, and a public map's page.
  case m, map
  case
    mindMaps = "mind-maps"
  case mistakes, mock, patterns
  case placementTest = "placement-test"
  case
    plan
  case planLink = "plan-link"
  case page
  case pronunciation
  case score, search,
    session, settings, speaking, start, stats, subscription, support
  case skillTest = "skill-test"
  case testOut = "test-out"
  case practice

  /// The app's first page, until a screen names itself.
  static let first = Self.learn
}

extension AppRoute {
  var failureScreen: FailureScreen {
    switch self {
    case .stages, .subject: .plan
    case .chapter, .languageUnit: .content
    case .mindMaps, .mindMap, .mindMapStudy, .ownMindMap: .mindMaps
    case .publicMindMap: .map
    case .sharedMindMap: .m
    case .exam: .exam
    case .mockChooser, .mock: .mock
    case .mistakes, .mistakePractice: .mistakes
    case .lessons: .lessons
    case .speaking, .speakingExam, .speakingCalls: .speaking
    case .statistics(let section): section?.failureScreen ?? .stats
    case .ask: .ask
    case .person, .personProject, .personSkill, .ownPage, .ownProject, .ownDomain: .page
    case .brands: .following
    case .brand, .brandCourse, .product, .job: .brand
    case .catalog, .course: .catalog
    case .search: .search
    case .session, .questionBlock: .session
    case .collection: .collection
    case .lesson: .learn
    case .skillTest: .skillTest
    case .testOut: .testOut
    case .focusTest: .focusTest
    case .placementTest: .placementTest
    case .levelTest: .levelTest
    case .challenge: .challenge
    case .checkpoint: .checkpoint
    case .essay, .writingAnswer: .essay
    case .pronunciation: .pronunciation
    case .conversation, .call: .conversation
    case .startGoal, .goalSetup, .courseStart, .missionDone: .start
    case .explain: .explain
    case .planLink: .planLink
    }
  }
}

extension AppTab {
  var failureScreen: FailureScreen {
    switch self {
    case .learn: .learn
    case .practice: .practice
    case .buddy: .buddy
    case .search: .search
    case .stats(let section): section.failureScreen
    default: studyRoute?.failureScreen ?? .learn
    }
  }
}

extension AppSheet {
  var failureScreen: FailureScreen {
    switch self {
    case .account: .settings
    case .examDateNote: .exam
    case .feedback, .keyboardShortcuts: .support
    case .chooseFocus, .makeRoom, .makeRoomForPlan: .plan
    case .mindMapMaker: .mindMaps
    case .readyLessons: .start
    case .search: .search
    case .signIn, .signInAfterLesson: .login
    case .subscription: .subscription
    case .tutor: .buddy
    }
  }
}

extension StatsSection {
  fileprivate var failureScreen: FailureScreen {
    switch self {
    case .level: .level
    case .energy: .energy
    case .activity: .activity
    case .score: .score
    case .patterns: .patterns
    }
  }
}
