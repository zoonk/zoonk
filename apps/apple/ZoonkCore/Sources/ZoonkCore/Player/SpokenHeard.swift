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
    public let tip: String?
    public let takeClip: Range<Int>?

    public init(
      text: String, audioUrl: String?, respelling: String?, tip: String?,
      takeClip: Range<Int>? = nil
    ) {
      self.text = text
      self.audioUrl = audioUrl
      self.respelling = respelling
      self.tip = tip
      self.takeClip = takeClip
    }
  }

  public let words: [Word]
  public let wordsToPractice: [PracticeWord]

  public init(words: [Word], wordsToPractice: [PracticeWord]) {
    self.words = words
    self.wordsToPractice = wordsToPractice
  }
}
