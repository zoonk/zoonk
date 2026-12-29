import Foundation

public enum FeedbackContentKind: String, Equatable, Sendable {
  case chapter
  case course
  /// A question from the bank, as review and the notebook ask it.
  case item
  case plan
  /// A lesson's screen.
  case step
}

/// What a Help message is: the learner picks it, and the box's prompt follows.
public enum FeedbackTopic: String, CaseIterable, Equatable, Sendable {
  case question
  case problem
  case idea
}

public enum FeedbackReportType: String, Equatable, Sendable {
  case saveFailure
  case birthYear
}

/// What a report is about: a piece of content, or a screen without one (main's `screen`).
public struct FeedbackContext: Equatable, Sendable {
  public let contentID: String?
  public let contentKind: FeedbackContentKind?
  public let screen: String
  public let reportType: FeedbackReportType?

  public init(contentID: String, contentKind: FeedbackContentKind, screen: String? = nil) {
    self.contentID = contentID
    self.contentKind = contentKind
    self.screen = screen ?? contentKind.rawValue
    reportType = nil
  }

  public init(screen: String, reportType: FeedbackReportType? = nil) {
    contentID = nil
    contentKind = nil
    self.screen = screen
    self.reportType = reportType
  }
}

public struct FeedbackSubmission: Equatable, Sendable {
  public let context: FeedbackContext?
  public let email: String?
  public let message: String
  public var topic: FeedbackTopic?

  public init(
    context: FeedbackContext? = nil, email: String?, message: String, topic: FeedbackTopic? = nil
  ) {
    self.context = context
    self.email = email
    self.message = message
    self.topic = topic
  }
}

public enum FeedbackFailure: Error, Equatable, Sendable {
  case network
  case unavailable
  case validation
}

public protocol FeedbackAPIClient: Sendable {
  func submit(_ submission: FeedbackSubmission, token: String?) async throws
}
