import SwiftUI

// Each seam has a default, so the player opens without the feature that owns it.

/// A lesson screen gives its sounds its own owner (`owned(by:)`), so leaving it stops only them.
/// `play` and `speak` return once the sound has played or was stopped.
struct LessonAudio: Sendable {
  enum Playback: Sendable {
    case ended, failed
  }

  private var owner = "lesson"
  private let playing:
    @MainActor @Sendable (URL, _ rate: Float, _ autoplay: Bool, _ owner: String) async -> Playback
  private let speaking:
    (
      @MainActor @Sendable (
        _ text: String, _ language: String, _ recording: URL?, _ rate: Float, _ autoplay: Bool,
        _ owner: String
      ) async -> Void
    )?
  typealias PlayTake = @MainActor @Sendable (Data, Range<Int>, String) async throws -> Void
  private let playingTake: PlayTake?
  private let stopping: @MainActor @Sendable (_ owner: String) -> Void
  private let reading: @MainActor @Sendable (_ owner: String) -> SpeechPlayer.State

  init(
    play:
      @escaping @MainActor @Sendable (URL, _ rate: Float, _ autoplay: Bool, _ owner: String)
      async -> Playback,
    speak: (
      @MainActor @Sendable (
        _ text: String, _ language: String, _ recording: URL?, _ rate: Float, _ autoplay: Bool,
        _ owner: String
      ) async -> Void
    )?,
    playTake: PlayTake? = nil,
    stop: @escaping @MainActor @Sendable (_ owner: String) -> Void,
    state: @escaping @MainActor @Sendable (_ owner: String) -> SpeechPlayer.State = { _ in .idle }
  ) {
    playing = play
    speaking = speak
    playingTake = playTake
    stopping = stop
    reading = state
  }

  /// Slow enough to hear each sound, close enough to real speech to still sound like the word.
  static let slowRate: Float = 0.7

  static let silent = LessonAudio(
    play: { _, _, _, _ in .failed }, speak: nil, stop: { _ in })

  func speak(autoplay: Bool = false) -> (
    @MainActor @Sendable (_ text: String, _ language: String, _ recording: URL?, _ rate: Float)
      async -> Void
  )? {
    guard let speaking else {
      return nil
    }

    let owner = owner
    return { text, language, recording, rate in
      await speaking(text, language, recording, rate, autoplay, owner)
    }
  }

  @MainActor
  @discardableResult
  func play(_ url: URL, rate: Float = 1, autoplay: Bool = false) async -> Playback {
    await playing(url, rate, autoplay, owner)
  }

  @MainActor
  func playTake(_ data: Data, milliseconds: Range<Int>) async throws {
    guard let playingTake else { throw APIError.unavailable }
    try await playingTake(data, milliseconds, owner)
  }

  /// A sound still loading never starts.
  @MainActor
  func stop() {
    stopping(owner)
  }

  /// How this owner's last sound is doing; observed by the view that reads it.
  @MainActor
  var state: SpeechPlayer.State { reading(owner) }

  func owned(by owner: String) -> LessonAudio {
    var audio = self
    audio.owner = owner
    return audio
  }
}

struct SpokenAnswerVerdict: Hashable, Sendable {
  let isCorrect: Bool
  /// Partial credit from 0 to 1.
  let score: Double?
  let transcript: String
  let feedback: String?
  let heard: SpokenHeard
  /// False when the sentence was fixed after the learner started: the take counts neither way.
  var checked = true
  /// The server's id for the take.
  var attemptId: String? = nil
  /// A wrong take not counted yet, which "I said it right" can take back.
  var dispute: SpokenTakeDispute? = nil
}

extension LessonStepResult {
  /// A miss shows the line the screen asked for.
  init(_ verdict: SpokenAnswerVerdict, on step: LessonStep) {
    let line: String? =
      if case .spokenAnswer(let said, _) = step.content { said.targetText } else { nil }
    self.init(
      isCorrect: verdict.isCorrect, answerText: verdict.transcript,
      correctAnswer: !verdict.isCorrect && verdict.checked ? line : nil,
      feedback: verdict.feedback)
    score = verdict.score
    heard = verdict.heard
    checked = verdict.checked
    attemptId = verdict.attemptId
  }
}

struct SpokenMistakeTarget: Sendable {
  let mistakeId: String
  var attemptId: String
  let run: MistakeRun
  let onStale: @MainActor @Sendable () -> Void
  let questionStartedAt: Date
  var practiceDurationMs: Int? = nil
}

struct SpokenAnswerContext {
  let lessonId: String
  let stepId: String
  let content: SpokenAnswerContent
  let isLocked: Bool
  /// Spoken grading waits for the lesson's run to start and for earlier disputes to settle.
  let waitForRun: @MainActor () async -> Bool
  /// The run's session, once it started.
  let studySessionId: @MainActor () -> String?
  /// The run of the lesson this screen opens, once it started; nil for a lesson's own screen.
  var openedRunId: @MainActor () -> String? = { nil }
  /// Whether the learner saw the line they were to say from memory first; nil for any other line.
  var usedHelp: Bool? = nil
  let onGraded: @MainActor (SpokenAnswerVerdict) -> Void
  var mistake: SpokenMistakeTarget? = nil
  var onPracticeGraded: (@MainActor (Components.Schemas.MistakePracticeFeedback) -> Void)? = nil
  var onCheckingChanged: (@MainActor (Bool) -> Void)? = nil
}

/// Records spoken answers. Without a recorder (`input` nil), a spoken screen plays its listening
/// exercise, or the lesson leaves it out.
struct SpokenAnswerRecording: Sendable {
  let input: (@MainActor @Sendable (SpokenAnswerContext) -> AnyView)?

  static let typed = SpokenAnswerRecording(input: nil)
}

struct LessonTutorScope: Hashable, Sendable {
  let lessonId: String
  let stepId: String?
  /// From 1.
  var stepNumber: Int?
  /// The learner's answer to the screen in view, once its result shows.
  var answer: LessonAnswer?
  var quote: LessonTutorQuote?
  /// The lesson's screens, for a question about the whole lesson.
  var stepIds: [String] = []
  /// The ones the panel offers, which the starting offer needn't be among.
  let suggestions: [Components.Schemas.LessonTutorSuggestion]
  var language: String = "en"
  /// The panel also offers "Why am I studying this?" (see `PlayableLesson.tutorAsksWhy`).
  var asksWhy = false
  /// The suggestion to start with (`simpler` when the learner seems stuck), if any.
  var startingOffer: LessonTutorOffer?
}

/// Each tap that offers a suggestion is its own offer, so it's put in the composer once.
struct LessonTutorOffer: Hashable, Sendable {
  let suggestion: Components.Schemas.LessonTutorSuggestion
  let stepId: String?
  let id = UUID()
}

struct LessonTutor: Sendable {
  /// Without it, the player has no Ask button.
  let panel: (@MainActor @Sendable (LessonTutorScope, _ isBeside: Bool) -> AnyView)?

  static let unavailable = LessonTutor(panel: nil)
}

/// A public lesson's screens need a session. Without it, a visitor is asked to log in.
struct LessonGuestStart: Sendable {
  let start: (@MainActor @Sendable () async -> Bool)?

  static let unavailable = LessonGuestStart(start: nil)
}

extension EnvironmentValues {
  @Entry var lessonAudio: LessonAudio = .silent
  @Entry var spokenAnswerRecording: SpokenAnswerRecording = .typed
  @Entry var lessonTutor: LessonTutor = .unavailable
  @Entry var lessonGuestStart: LessonGuestStart = .unavailable
}
