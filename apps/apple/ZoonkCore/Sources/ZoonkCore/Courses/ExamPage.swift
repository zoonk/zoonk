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
  /// The jobs, phases or papers the exam is taken for; empty when the exam is one. Beside them, the
  /// other facts are the ones they all share, and nil for the rest.
  public let jobs: [Job]
  public let noticeURL: URL?
  public let parts: [Part]
  /// What the job pays someone who starts in it; nil when the notice doesn't say.
  public let pay: Pay?

  public init(
    board: String?, examDate: String?, examDateExpected: Bool, jobs: [Job] = [], noticeURL: URL?,
    parts: [Part], pay: Pay? = nil
  ) {
    self.board = board
    self.examDate = examDate
    self.examDateExpected = examDateExpected
    self.jobs = jobs
    self.noticeURL = noticeURL
    self.parts = parts
    self.pay = pay
  }

  /// Main's `MAX_JOB_STARTS`: more of them would push the page's own words off the first screen.
  private static let mostJobStarts = 4

  /// The jobs that each start from a button of their own; none when one start asks which.
  public var jobStarts: [Job] {
    jobs.count <= Self.mostJobStarts ? jobs : []
  }

  /// One of the exam's jobs, phases or papers, with what its own notice says.
  public struct Job: Codable, Equatable, Identifiable, Sendable {
    public let board: String?
    public let examDate: String?
    public let examDateExpected: Bool
    /// The same in every language: a goal for this job has it as its `examJobID`.
    public let id: String
    /// As its notice names it, which starting it sends.
    public let name: String
    public let noticeURL: URL?
    public let parts: [Part]
    public let pay: Pay?
    /// How many questions its notice says it has in all.
    public let questions: Int?

    public init(
      board: String?, examDate: String?, examDateExpected: Bool, id: String, name: String,
      noticeURL: URL?, parts: [Part], pay: Pay? = nil, questions: Int?
    ) {
      self.board = board
      self.id = id
      self.examDate = examDate
      self.examDateExpected = examDateExpected
      self.name = name
      self.noticeURL = noticeURL
      self.parts = parts
      self.pay = pay
      self.questions = questions
    }
  }

  public struct Pay: Codable, Equatable, Sendable {
    public enum Period: String, Codable, Sendable {
      case hour, month, week, year
    }

    /// In the currency's main unit.
    public let amount: Double
    /// An ISO 4217 code.
    public let currency: String
    public let per: Period

    public init(amount: Double, currency: String, per: Period) {
      self.amount = amount
      self.currency = currency
      self.per = per
    }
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
