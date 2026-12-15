import Foundation

/// Mirrors main's `getGivenMode` and `getAnswerMode`: a spoken screen is said or listened to, never
/// typed. One that can be neither now (`cantAnswer`) is left out of a lesson. An answer an older app
/// typed (`typed`) still shows the way it was given.
public enum SpokenAnswerMode: Equatable, Sendable {
  case speak
  case listen
  case typed
  case cantAnswer

  public init(
    canListen: Bool, canSpeak: Bool, cantTalk: Bool, cantListen: Bool,
    lockedAnswer: LessonAnswer? = nil, heard: SpokenHeard? = nil
  ) {
    if heard != nil {
      self = .speak
    } else if case .spokenAnswer = lockedAnswer {
      self = .typed
    } else if canListen, case .listening = lockedAnswer {
      self = .listen
    } else if cantTalk || !canSpeak {
      self = canListen && !cantListen ? .listen : .cantAnswer
    } else {
      self = .speak
    }
  }
}

extension LanguageExercise {
  /// A learner who can't listen today reads a listening sentence, so it stays quiet.
  public func promptAudio(cantListen: Bool) -> URL? {
    cantListen && kind == .listening ? nil : promptAudio
  }

  /// Main's `getPlayerStepAudioUrl`.
  public var promptAudio: URL? {
    let url: String? =
      switch kind {
      case .vocabulary: word?.audioUrl
      case .alphabet: content.audioUrl
      case .listening: sentence?.audioUrl
      default: nil
      }

    return url.flatMap(URL.init(string:))
  }
}

extension HookContent {
  /// A hook that asks for a guess first, with its question and options.
  public var asksGuess: Bool {
    variant == .guess && question != nil && options != nil
  }
}

extension LessonStep {
  public var opensLesson: Bool {
    if case .hook(let hook) = content { !hook.asksGuess } else { false }
  }

  /// Text that teaches, which the buddy can explain another way, as main's aside offers beside it.
  public var teachesInText: Bool {
    switch content {
    case .explanation: true
    case .hook(let hook): !hook.asksGuess
    default: false
    }
  }

  public var showsOwnResult: Bool {
    kind == .challenge
  }

  public func spokenAnswerMode(
    canSpeak: Bool, cantTalk: Bool, cantListen: Bool, lockedAnswer: LessonAnswer?,
    heard: SpokenHeard?
  ) -> SpokenAnswerMode? {
    guard case .spokenAnswer(_, let listening) = content else { return nil }

    return SpokenAnswerMode(
      canListen: listening != nil, canSpeak: canSpeak, cantTalk: cantTalk, cantListen: cantListen,
      lockedAnswer: lockedAnswer, heard: heard)
  }

  /// A spoken screen nobody can answer now, which the lesson leaves out: it can't be said aloud
  /// (`canSpeak` false) and has no listening version the learner can play instead.
  public func isUnanswerableAloud(canSpeak: Bool, cantListen: Bool) -> Bool {
    spokenAnswerMode(
      canSpeak: canSpeak, cantTalk: false, cantListen: cantListen, lockedAnswer: nil, heard: nil)
      == .cantAnswer
  }

  /// The prompt this screen plays. Main's `ListeningInstead`: a spoken screen answered by listening
  /// is a listening screen.
  public func shownPromptAudio(spokenMode: SpokenAnswerMode?, cantListen: Bool) -> URL? {
    switch content {
    case .spokenAnswer(_, let listening?):
      spokenMode == .listen ? listening.promptAudio(cantListen: cantListen) : nil
    case .language(let exercise, _):
      exercise.promptAudio(cantListen: cantListen)
    default:
      nil
    }
  }
}
