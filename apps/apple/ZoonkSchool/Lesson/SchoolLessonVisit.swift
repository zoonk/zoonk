import SwiftUI

/// One student's visit to the lesson their class was given, on the school's own record: nothing here
/// leads to an account, and what a child does is told to nobody else.
@MainActor
final class SchoolLessonVisit: LessonServices {
  private let work: GivenWork
  private let student: StudentStore
  private let api: SchoolLessonAPI
  /// The work their answers go to, once it started.
  private var runID: String?

  init(work: GivenWork, student: StudentStore) {
    self.work = work
    self.student = student
    api = SchoolLessonAPI(client: student.client)
  }

  private var given: GivenLesson { work.lesson }
  private var cache: SchoolCache { student.cache }
  var learnerID: String? { try? cache.session.ownID }

  var session: LessonSession? {
    cache.session.authenticatedSession.map { LessonSession(id: $0.bearerToken) }
  }

  var isRestoringSession: Bool { false }
  var asksForSessionFirst: Bool { false }

  func runRequested() {}
  func openRun() async -> LessonRunOpening { .open }
  func cancelRunOpening() {}

  func start(runID: String?, for session: LessonSession?) async
    -> MutationResult<LessonStartOutcome>
  {
    let started = await write(for: session) { [api, given] in try await api.start(given, $0) }
    if case .done(.success(let run)) = started { self.runID = run.runId }
    return started
  }

  func check(_ check: LessonCheck, for session: LessonSession?) async
    -> MutationResult<LessonCheckOutcome>
  {
    guard isTalk(check.stepID) else {
      return await write(for: session) { [api] in try await api.check(check, $0) }
    }

    guard check.practiceAction == .record else {
      var open = LessonStepResult(
        isCorrect: false, answerText: nil, correctAnswer: nil, feedback: nil)
      open.checked = false
      open.practiceStatus = check.practiceAction == ._defer ? "deferred" : "ready"
      return .done(.checked(open))
    }

    let said = LessonCheck(
      stepID: check.stepID, answer: .said, attemptID: check.attemptID,
      durationMs: check.durationMs, runID: check.runID, usedHelp: check.usedHelp)
    return await write(for: session) { [api] in try await api.check(said, $0) }
  }

  /// A talk to somebody, which nobody at a school scores: its recording stays on the device, where
  /// the student hears it again beside an example, and only that they said it is kept.
  private func isTalk(_ stepID: String) -> Bool {
    guard case .ready(let lesson) = student.lesson[given].value,
      case .activity(let content) = lesson.steps.first(where: { $0.id == stepID })?.content
    else { return false }
    return content.template == SpeakFields.template
  }

  func keepPlace(
    _ input: Components.Schemas.LessonPlaceInput, for session: LessonSession?
  ) async -> MutationResult<Bool> {
    await write(for: session) { [api, given] in
      try await api.keepPlace(input, of: given, $0)
    }
  }

  func updateClock(
    _ input: Components.Schemas.LessonClockInput, for session: LessonSession?
  ) async -> MutationResult<Bool> {
    await write(for: session) { [api] in try await api.keepClock(input, $0) }
  }

  func complete(_ completion: LessonCompletion, for session: LessonSession?) async
    -> MutationResult<LessonCompletionOutcome>
  {
    await write(for: session, invalidating: .ownWork) { [api, work] in
      try await api.finish(completion, of: work, $0)
    }
  }

  func completed(_ summary: LessonCompletionSummary, for session: LessonSession?) async {}

  /// The school and the family decide whether a model may explain a child's answers.
  var help: LessonHelp { student.lessonFacts[given]?.isAIOn == true ? .explanations : [] }

  func hint(stepID: String, request: CodeHintRequest, for session: LessonSession?) async
    -> MutationResult<CodeHintOutcome>
  { .obsolete }

  func explainAnswer(stepID: String, answer: String, for session: LessonSession?) async
    -> MutationResult<AnswerExplanationOutcome>
  {
    guard let runID else { return .done(.failed) }

    return await write(for: session) { [api] in
      do {
        return try await api.why(stepID: stepID, runID: runID, $0).map { .explained($0) }
          ?? .failed
      } catch is SchoolRefusal {
        return .failed
      }
    }
  }

  func uploadSketch(_ photo: UIImage, stepID: String, runID: String, for session: LessonSession?)
    async -> ActivityAnswer?
  { nil }

  func exampleLine(stepID: String, for session: LessonSession) async -> String? { nil }
  func writeExampleLines(stepID: String, for session: LessonSession?) async {}

  /// A class is only ever given a lesson that's written.
  var isAskedToWrite: Bool { false }
  func followUnwritten(
    _ outline: LessonOutline, refreshed: Bool, for session: LessonSession?,
    show: @MainActor () -> Void
  ) async -> LessonUnwritten { .failed }

  func soundsEnabled() async -> Bool { true }
  /// A tablet goes from hand to hand, so the switch holds for this visit.
  func saveSounds(_ enabled: Bool) async -> Bool { true }
  func saveReadingScript(_ script: ReadingScript, language: String) async -> Bool { false }

  func track(_ event: LessonEvent) {}

  var isHeard: Bool { student.lessonFacts[given]?.isHeard == true }

  /// Hears one line of a language. The school keeps whether it was right and the words, never the sound.
  func hear(_ recording: VoiceRecording, stepID: String, usedHelp: Bool?) async
    -> GradeOutcome<HeardLine>
  {
    guard let runID else { return .failed }

    let heard = await write(for: session) { [api] in
      try await api.hear(recording, stepID: stepID, runID: runID, usedHelp: usedHelp, $0)
    }
    return switch heard {
    case .done(let line): line.map { .graded($0) } ?? .noSpeech
    case .failed: .failed
    case .obsolete: .obsolete
    }
  }

  /// "I said it right": the take counts neither way, and nobody is sent its sound.
  func dispute(of grade: Components.Schemas.SpokenAnswerGrade, audio: Data) -> SpokenTakeDispute? {
    guard let takeID = grade.disputeId, let runID else { return nil }

    return SpokenTakeDispute(
      takeId: takeID, audio: audio,
      requests: .init(
        dispute: { [weak self] takeID in
          guard let self else { return .obsolete }
          return await write(for: session) { [api] in
            SpokenTakeDispute.Answer(
              isDisputed: try await api.dismiss(takeID, runID: runID, $0), wantsRecording: false)
          }
        }, send: { _, _ in .done(false) }))
  }

  private func write<Value: Sendable>(
    for session: LessonSession?, invalidating domains: Set<DataDomain> = [],
    _ operation: (AuthenticatedSession) async throws -> Value
  ) async -> MutationResult<Value> {
    await cache.mutate(invalidating: domains) { identity in
      guard identity.bearerToken == session?.id else {
        throw CancellationError()
      }

      return try await operation(identity)
    }
  }
}
