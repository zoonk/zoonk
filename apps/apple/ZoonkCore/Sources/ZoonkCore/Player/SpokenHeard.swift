import Foundation

/// What was heard, word by word against the expected sentence, and at most two words to practice.
public struct SpokenHeard: Hashable, Sendable {
  public struct Word: Hashable, Sendable {
    public enum Status: String, Hashable, Sendable {
      case correct
      case different
      case missed
    }

    public let text: String
    public let status: Status
    /// What was heard in its place; nil when right or not heard.
    public let heard: String?

    public init(text: String, status: Status, heard: String?) {
      self.text = text
      self.status = status
      self.heard = heard
    }
  }

  public struct PracticeWord: Hashable, Sendable {
    public let text: String
    /// Nil when the word has no recording: it's read aloud instead.
    public let audioUrl: String?
    public let respelling: String?
    /// How it's read in Latin letters, for a line in another script.
    public let romanization: String?
    public let tip: String?
    public let takeClip: Range<Int>?

    public init(
      text: String, audioUrl: String?, respelling: String?, romanization: String? = nil,
      tip: String?, takeClip: Range<Int>? = nil
    ) {
      self.text = text
      self.audioUrl = audioUrl
      self.respelling = respelling
      self.romanization = romanization
      self.tip = tip
      self.takeClip = takeClip
    }
  }

  public let words: [Word]
  public let wordsToPractice: [PracticeWord]
  /// How the transcript sounds, for a line shown with its sound.
  public let transcriptRomanization: String?

  public init(
    words: [Word], wordsToPractice: [PracticeWord], transcriptRomanization: String? = nil
  ) {
    self.words = words
    self.wordsToPractice = wordsToPractice
    self.transcriptRomanization = transcriptRomanization
  }

  /// Whether it said every word of the line.
  public var saysTheLine: Bool {
    words.allSatisfy { $0.status == .correct }
  }

  /// The line, with the words that came out as others marked. Nil with none of its words said, since
  /// there's nothing to tell apart.
  public func markedLine(_ line: String) -> [VerdictDiff.Part]? {
    guard words.contains(where: { $0.status == .correct }) else { return nil }
    let missed = Set(words.filter { $0.status != .correct }.map(\.text))

    return line.split(whereSeparator: \.isWhitespace).enumerated().flatMap { index, word in
      let part = VerdictDiff.Part(
        kind: missed.contains(String(word)) ? .right : .same, text: String(word))
      return index == 0 ? [part] : [VerdictDiff.Part(kind: .same, text: " "), part]
    }
  }
}
