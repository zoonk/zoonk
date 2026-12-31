import SwiftUI

/// Main's `reportShownFailure` kinds: the shared piece that showed a learner a failure.
enum ShownFailure: String, Sendable {
  case answers = "answers that didn't go through"
  case change = "a change that didn't save"
  case line = "a failure line"
  case preparationFailed = "something being prepared that failed"
  case preparationNotStarted = "something being prepared that never started"
  case page = "content that didn't load"
  case lesson = "a lesson that didn't open"
  case signIn = "a sign-in that didn't go through"
}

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
}

struct ShownFailureReport: Equatable, Sendable {
  let message: String
  let fingerprint: [String]
  /// Main's `failure.route` tag.
  let route: String
  var requests: [FailedRequest] = []

  var request: FailedRequest? {
    requests.count == 1 ? requests.first : nil
  }
}

/// Reports a failure a learner was shown, such as a change that didn't save, which the API may have
/// refused without reporting it. One issue per kind and screen, as main's are, and nothing while the
/// device is offline. Release builds send it (`ErrorReporting.start()`); elsewhere it goes nowhere.
struct ShownFailures: Equatable {
  var screen = FailureScreen.learn
  var isOnline: @MainActor @Sendable () -> Bool = { true }
  var failedRequests: @Sendable () -> [FailedRequest] = { [] }
  var send: @MainActor (ShownFailureReport) -> Void = { _ in }

  /// The app sets where reports go once, at launch, so only the screen tells two apart, and the
  /// views that read it update only when it changes.
  static func == (lhs: Self, rhs: Self) -> Bool {
    lhs.screen == rhs.screen
  }

  @MainActor
  func report(_ failure: ShownFailure) {
    guard isOnline() else {
      return
    }

    send(
      ShownFailureReport(
        message: "A learner was shown: \(failure.rawValue)",
        fingerprint: ["shown-failure", failure.rawValue, screen.rawValue],
        route: "/\(screen.rawValue)", requests: failedRequests()))
  }
}

extension EnvironmentValues {
  @Entry var shownFailures = ShownFailures()
}

extension View {
  /// The screen a failure shown in this view is reported on.
  func failureScreen(_ screen: FailureScreen) -> some View {
    transformEnvironment(\.shownFailures) { $0.screen = screen }
  }

  /// Reports `failure` once each time it shows: as this view appears with `isShown`, as `isShown`
  /// turns true, or as the failure on screen changes, such as a retry that was offline and now
  /// fails. A nil failure is one the screen expects, such as a code that isn't right, and is never
  /// reported.
  func reportsShownFailure(_ failure: ShownFailure?, when isShown: Bool = true) -> some View {
    modifier(ShownFailureReporting(failure: failure, isShown: isShown))
  }
}

private struct ShownFailureReporting: ViewModifier {
  @Environment(\.shownFailures) private var shownFailures

  let failure: ShownFailure?
  let isShown: Bool

  private var shown: ShownFailure? { isShown ? failure : nil }

  func body(content: Content) -> some View {
    content
      .onChange(of: shown, initial: true) {
        if let shown {
          shownFailures.report(shown)
        }
      }
  }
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
