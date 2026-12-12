import AVFoundation
import SwiftUI

// Each seam has a working default, so the player plays without the feature that owns it.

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
        _ text: String, _ language: String, _ recording: URL?, _ rate: Float, _ owner: String
      ) async -> Void
    )?
  private let stopping: @MainActor @Sendable (_ owner: String) -> Void

  init(
    play:
      @escaping @MainActor @Sendable (URL, _ rate: Float, _ autoplay: Bool, _ owner: String)
      async -> Playback,
    speak: (
      @MainActor @Sendable (
        _ text: String, _ language: String, _ recording: URL?, _ rate: Float, _ owner: String
      ) async -> Void
    )?,
    stop: @escaping @MainActor @Sendable (_ owner: String) -> Void
  ) {
    playing = play
    speaking = speak
    stopping = stop
  }

  /// Slow enough to hear each sound, close enough to real speech to still sound like the word.
  static let slowRate: Float = 0.7

  /// Starts a recording and returns at once.
  static let system = LessonAudio(
    play: { url, rate, _, _ in
      SystemAudioPlayer.shared.play(url, rate: rate)
      return .ended
    },
    speak: nil,
    stop: { _ in SystemAudioPlayer.shared.stop() })

  /// Only on a tap. Reads text aloud, or plays its recording when it has one, reading the text when
  /// the recording won't play. Without it, text without a recording has no sound button.
  var speak:
    (
      @MainActor @Sendable (_ text: String, _ language: String, _ recording: URL?, _ rate: Float)
        async -> Void
    )?
  {
    guard let speaking else {
      return nil
    }

    let owner = owner
    return { text, language, recording, rate in
      await speaking(text, language, recording, rate, owner)
    }
  }

  @MainActor
  @discardableResult
  func play(_ url: URL, rate: Float = 1, autoplay: Bool = false) async -> Playback {
    await playing(url, rate, autoplay, owner)
  }

  /// A sound still loading never starts.
  @MainActor
  func stop() {
    stopping(owner)
  }

  func owned(by owner: String) -> LessonAudio {
    var audio = self
    audio.owner = owner
    return audio
  }
}

@MainActor
private final class SystemAudioPlayer {
  static let shared = SystemAudioPlayer()
  private var player: AVPlayer?

  func play(_ url: URL, rate: Float) {
    try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    let player = AVPlayer(url: url)
    self.player = player
    player.playImmediately(atRate: rate)
  }

  func stop() {
    player?.pause()
    player = nil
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

/// What was heard, word by word against the expected sentence, and at most two words to practice.
struct SpokenHeard: Hashable, Sendable {
  struct Word: Hashable, Sendable {
    enum Status: String, Hashable, Sendable {
      case correct
      case different
      case missed
    }

    let text: String
    let status: Status
    /// What was heard in its place; nil when right or not heard.
    let heard: String?
  }

  struct PracticeWord: Hashable, Sendable {
    let text: String
    /// Nil when the word has no recording: it's read aloud instead.
    let audioUrl: String?
    let respelling: String?
    let tip: String?
  }

  let words: [Word]
  let wordsToPractice: [PracticeWord]
}

struct SpokenMistakeTarget: Sendable {
  let mistakeId: String
  let attemptId: String
  let goalId: String?
  var blockId: String? = nil
  var mockId: String? = nil
  let answerIds: [String]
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
  /// The panel also offers "Why am I studying this?" (see `PlayableLesson.tutorAsksWhy`).
  var asksWhy = false
  /// The suggestion to start with (`simpler` when the learner seems stuck), if any.
  var startingOffer: LessonTutorOffer?
}

/// Each tap that offers a suggestion is its own offer, so it's put in the composer, or asked, once.
struct LessonTutorOffer: Hashable, Sendable {
  let suggestion: Components.Schemas.LessonTutorSuggestion
  let stepId: String?
  var sendsAtOnce = false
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
  @Entry var lessonAudio: LessonAudio = .system
  @Entry var spokenAnswerRecording: SpokenAnswerRecording = .typed
  @Entry var lessonTutor: LessonTutor = .unavailable
  @Entry var lessonGuestStart: LessonGuestStart = .unavailable
}
