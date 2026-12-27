import Foundation

/// What an exam's page shows, from its official notice. An exam has no chapters of its own:
/// starting it makes the plan typing its name does.
public struct ExamPage: Codable, Equatable, Sendable {
  /// Who runs the exam.
  public let board: String?
  /// The next exam day an official document names; nil when none is ahead.
  public let examDate: String?
  /// The document calls the day probable, so it can still move.
  public let examDateExpected: Bool
  public let noticeURL: URL?
  public let parts: [Part]

  public init(
    board: String?, examDate: String?, examDateExpected: Bool, noticeURL: URL?, parts: [Part]
  ) {
    self.board = board
    self.examDate = examDate
    self.examDateExpected = examDateExpected
    self.noticeURL = noticeURL
    self.parts = parts
  }

  public struct Part: Codable, Equatable, Sendable {
    public let choices: [Choice]
    /// Nil when the notice names no parts.
    public let name: String?
    public let questions: Int?
    /// What every candidate sits.
    public let subjects: [Subject]

    public init(choices: [Choice], name: String?, questions: Int?, subjects: [Subject]) {
      self.choices = choices
      self.name = name
      self.questions = questions
      self.subjects = subjects
    }
  }

  /// What candidates pick between: nobody studies every option.
  public struct Choice: Codable, Equatable, Sendable {
    public let fewest: Int
    public let name: String
    public let options: [Subject]
    /// The most a candidate takes; nil when no one number is right for all of them.
    public let take: Int?

    public init(fewest: Int, name: String, options: [Subject], take: Int?) {
      self.fewest = fewest
      self.name = name
      self.options = options
      self.take = take
    }
  }

  public struct Subject: Codable, Equatable, Sendable {
    public let name: String
    /// The options whose candidates alone sit it; empty when everyone does.
    public let onlyFor: [String]
    public let questions: Int?
    public let topics: [String]

    public init(name: String, onlyFor: [String], questions: Int?, topics: [String]) {
      self.name = name
      self.onlyFor = onlyFor
      self.questions = questions
      self.topics = topics
    }
  }
}
