import Foundation

/// A spoken screen is said, built from tiles or listened to, never typed: `typed` shows an answer an older app saved.
/// A screen that can be neither now (`cantAnswer`) is left out of a lesson.
public enum SpokenAnswerMode: Equatable, Sendable {
  case speak
  case listen
  /// A line from memory, built from its tiles by a learner who can't talk.
  case build
  case typed
  case cantAnswer

  public init(
    canListen: Bool, canSpeak: Bool, cantTalk: Bool, cantListen: Bool, canRead: Bool = false,
    canBuild: Bool = false, answer: LessonAnswer? = nil, heard: SpokenHeard? = nil
  ) {
    if heard != nil || answer == .said {
      self = .speak
    } else if case .spokenAnswer = answer {
      self = .typed
    } else if canListen || canRead, case .listening = answer {
      self = .listen
    } else if canBuild, case .reading = answer {
      self = .build
    } else if (cantTalk || !canSpeak) && canBuild {
      self = .build
    } else if cantTalk || !canSpeak {
      self = canRead || (canListen && !cantListen) ? .listen : .cantAnswer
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

  /// The recording of the text a choice asks about, which never plays on its own.
  public var textAudio: URL? {
    kind == .multipleChoice ? sentence?.audioUrl.flatMap(URL.init(string:)) : nil
  }
}

extension HookContent {
  /// A hook that asks for a guess first, with its question and options.
  public var asksGuess: Bool {
    variant == .guess && question != nil && options != nil
  }
}

extension LessonStep {
  /// Text that teaches, which the buddy can explain another way, as main's aside offers beside it.
  public var teachesInText: Bool {
    switch content {
    case .explanation: true
    case .hook(let hook): !hook.asksGuess
    default: false
    }
  }

  /// `comesBack`: the screen is asked again after a miss, not aloud while there's another way. A
  /// line missed from memory is built from tiles, since what went wrong may have been the sound, and
  /// any other was missed by ear.
  public func spokenAnswerMode(
    canSpeak: Bool, cantTalk: Bool, cantListen: Bool, comesBack: Bool = false,
    answer: LessonAnswer?, heard: SpokenHeard?
  ) -> SpokenAnswerMode? {
    guard case .spokenAnswer(let content, let listening) = content else { return nil }

    func mode(cantTalk: Bool) -> SpokenAnswerMode {
      SpokenAnswerMode(
        canListen: listening?.promptAudio != nil, canSpeak: canSpeak, cantTalk: cantTalk,
        cantListen: cantListen, canRead: listening?.sentence?.readsItself == false,
        canBuild: content.fromMemory != nil && listening != nil,
        answer: answer, heard: heard)
    }

    if comesBack {
      let unspoken = mode(cantTalk: true)
      if unspoken != .cantAnswer { return unspoken }
    }

    return mode(cantTalk: cantTalk)
  }

  public func spokenSampleAnswer(mode: SpokenAnswerMode?) -> String? {
    guard case .spokenAnswer(let content, let listening) = content else { return nil }
    return mode == .listen ? listening?.sentence?.translation : content.targetText
  }

  /// A spoken screen nobody can answer now, which the lesson leaves out: it can't be said aloud
  /// (`canSpeak` false) and has no listening version the learner can play instead.
  public func isUnanswerableAloud(canSpeak: Bool, cantListen: Bool) -> Bool {
    spokenAnswerMode(
      canSpeak: canSpeak, cantTalk: false, cantListen: cantListen, answer: nil, heard: nil)
      == .cantAnswer
  }

  /// The line asked aloud, as the learner hears it: from memory it stays silent until it's shown
  /// (`isShown`), by them or by the verdict.
  public func lineAudio(spokenMode: SpokenAnswerMode?, isShown: Bool) -> URL? {
    guard case .spokenAnswer(let content, let listening?) = content,
      spokenMode != .listen, spokenMode != .build,
      content.fromMemory == nil || isShown
    else { return nil }

    return listening.promptAudio
  }

  /// The prompt this screen plays: a spoken screen answered by listening is a listening screen.
  public func shownPromptAudio(spokenMode: SpokenAnswerMode?, cantListen: Bool) -> URL? {
    switch content {
    case .spokenAnswer(_, let listening?):
      spokenMode == .listen ? listening.promptAudio(cantListen: cantListen) : nil
    case .language(let exercise, _):
      exercise.promptAudio(cantListen: cantListen)
    case .check, .explanation:
      isHeard && !cantListen ? voice?.audioUrl : nil
    default:
      nil
    }
  }
}

extension Array where Element == LanguageExercise.WordOption {
  public func slots(for words: [String], picked: [Int?]) -> [Int?] {
    var used = Set<Int>()
    return words.enumerated().map { position, word in
      guard !word.isEmpty else { return nil }
      if picked.indices.contains(position), let slot = picked[position],
        indices.contains(slot), self[slot].word == word, used.insert(slot).inserted
      {
        return slot
      }
      let slot = indices.first { !used.contains($0) && self[$0].word == word }
      if let slot { used.insert(slot) }
      return slot
    }
  }
}
