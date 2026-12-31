import SwiftUI

/// The session a lesson is played in. Two are equal only while that session goes on, so an answer
/// or a result is never shown or sent for someone else.
struct LessonSession: Hashable, Sendable {
  let id: String
}

/// What a lesson asks of the app that plays it: its requests, whose they are, and what it keeps.
///
/// Every request is made for the session it's given: once that session changed, the answer is
/// `.obsolete`. The shared player knows nothing of the stores, routes or limits behind these.
@MainActor
protocol LessonServices: AnyObject, Sendable {
  /// Nil while nobody is signed in.
  var session: LessonSession? { get }
  /// The saved session is still being checked, so the lesson waits and reads once.
  var isRestoringSession: Bool { get }
  /// Whose answers and places this device keeps.
  var learnerID: String? { get }
  /// The lesson asks for a session before it reads anything.
  var asksForSessionFirst: Bool { get }

  /// The learner acted, so the run will start: what opens it can go out now.
  func runRequested()
  /// Waits for what has to be open before the run starts.
  func openRun() async -> LessonRunOpening
  /// The lesson closed before it began.
  func cancelRunOpening()
  /// `runID` goes on with that run; without one a new run starts, or the open one goes on.
  func start(runID: String?, for session: LessonSession?) async
    -> MutationResult<LessonStartOutcome>
  func check(_ check: LessonCheck, for session: LessonSession?) async
    -> MutationResult<LessonCheckOutcome>
  /// False when the server left it out, as for a place older than the one it has.
  func keepPlace(_ input: Components.Schemas.LessonPlaceInput, for session: LessonSession?) async
    -> MutationResult<Bool>
  /// False when the server dropped this clock, so running counts again only from a new start.
  func updateClock(_ input: Components.Schemas.LessonClockInput, for session: LessonSession?) async
    -> MutationResult<Bool>
  func complete(_ completion: LessonCompletion, for session: LessonSession?) async
    -> MutationResult<LessonCompletionOutcome>
  /// The lesson is saved and its end shows.
  func completed(_ summary: LessonCompletionSummary, for session: LessonSession?) async

  /// What the lesson can ask for; it draws no button for the rest.
  var help: LessonHelp { get }
  /// Only on the learner's tap: it may run AI.
  func hint(stepID: String, request: CodeHintRequest, for session: LessonSession?) async
    -> MutationResult<CodeHintOutcome>
  /// Only on the learner's tap: it may run AI.
  func explainAnswer(stepID: String, answer: String, for session: LessonSession?) async
    -> MutationResult<AnswerExplanationOutcome>
  /// Nil when the photo couldn't be sent.
  func uploadSketch(_ photo: UIImage, stepID: String, runID: String, for session: LessonSession?)
    async -> ActivityAnswer?
  /// Reading never writes one.
  func exampleLine(stepID: String, for session: LessonSession) async -> String?
  /// Writes every screen's example line. Only after the learner's first action: it may run AI.
  func writeExampleLines(stepID: String, for session: LessonSession?) async

  /// The learner asked for the lesson before their session began. What's on screen stays while the lesson
  /// is read again for it, and `followUnwritten` writes it.
  var isAskedToWrite: Bool { get }
  /// A lesson whose screens aren't written yet. `show` puts `LessonAppViews.notWritten` on screen;
  /// `refreshed` says the lesson was just read again.
  func followUnwritten(
    _ outline: LessonOutline, refreshed: Bool, for session: LessonSession?,
    show: @MainActor () -> Void
  ) async -> LessonUnwritten

  func soundsEnabled() async -> Bool
  /// False when it didn't save.
  func saveSounds(_ enabled: Bool) async -> Bool
  /// False when it didn't save.
  func saveReadingScript(_ script: ReadingScript, language: String) async -> Bool

  func track(_ event: LessonEvent)
}

struct LessonHelp: OptionSet, Sendable {
  let rawValue: Int

  /// "Explain my answer" on a wrong answer the learner wrote.
  static let explanations = LessonHelp(rawValue: 1)
  /// Hints written for the learner's own code.
  static let hints = LessonHelp(rawValue: 2)
  /// A photo of a drawing made on paper.
  static let photos = LessonHelp(rawValue: 4)

  static let all: LessonHelp = [.explanations, .hints, .photos]
}

enum LessonRunOpening {
  case open
  case refused(LessonRunRefusal)
  /// Something else opens in the lesson's place.
  case elsewhere(@MainActor () -> Void)
  case obsolete
}

/// Where an unwritten lesson stands once its app has followed it.
enum LessonUnwritten {
  case stays
  case readAgain
  case failed
}

struct LessonCheck: Sendable {
  let stepID: String
  let answer: LessonAnswer
  /// When it was given, only for one given before the run started.
  var answeredAt: Date?
  let attemptID: String
  let durationMs: Int
  let runID: String
  let usedHelp: Bool
  var retryRound: Int?
  var practiceAction: Components.Schemas.LessonStepCheckInput.PracticeActionPayload?
  var recording: Data?
}

struct LessonCompletion: Sendable {
  let runID: String
  let skippedWritingStepIDs: [String]
  let unplayableStepIDs: [String]
}

/// What a lesson tells its app as it's played.
enum LessonEvent {
  /// `opens`: the lesson's first screen, with no answer picked before it opened. `repeats`: a
  /// practice done again.
  case answered(LessonStep, opens: Bool, repeats: Bool)
  case answerExplained(stepKind: String, verdict: String)
  /// `offered`: the learner looked stuck, so the button offered help.
  case tutorOpened(offered: Bool)
  case hintAsked(template: String, number: Int)
  case hintShown(template: String, number: Int)
  case matchedAfterHint(template: String)
  case solutionShown(template: String)
  case selfChecked
  /// The learner closed the lesson or left the app.
  case left(LessonPlayerState)
}

enum LessonStartOutcome: Sendable {
  case success(LessonRunStart)
  /// The app needs something first, which it shows in the lesson's place.
  case setupRequired
  case failure(LessonRunRefusal)
}

struct LessonRunStart: Hashable, Sendable {
  let runId: String
  var sessionId: String? = nil
  var clockId: String? = nil
  /// When this sitting's run started: earlier answers came from sittings before it.
  let startedAt: Date
  let answers: [LessonRunAnswer]
  var place: LessonPlace?
  let hyperdrive: LessonHyperdriveStart
  let optionalStepIds: [String]
  /// The learner saved the lesson to do again.
  var saved = false
}

enum LessonCheckOutcome: Hashable, Sendable {
  case checked(LessonStepResult)
  /// Worth sending again (the connection, the server).
  case failed
  /// Never worth sending again: the run finished, or the answer doesn't fit the screen.
  case refused
}

enum LessonCompletionOutcome: Equatable, Sendable {
  case completed(LessonCompletionSummary)
  /// An answer the screens show never reached the server.
  case incomplete
  case failed
}

enum AnswerExplanationOutcome: Hashable, Sendable {
  case explained(String)
  case refused(LessonRunRefusal)
  case failed
}

/// `LessonCompletionSummary` is what the app's own server answers when a lesson ends: each app
/// defines it for its own end.
typealias LessonPlayerState = LessonPlayerEngine<LessonCompletionSummary>
