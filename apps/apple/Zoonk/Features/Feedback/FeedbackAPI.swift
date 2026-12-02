import Foundation
import OpenAPIRuntime

enum FeedbackContentKind: String, Equatable, Sendable {
  case chapter
  case course
  /// A question from the bank, as review and the notebook ask it.
  case item
  case plan
  /// A lesson's screen.
  case step
}

/// What a Help message is: the learner picks it, and the box's prompt follows.
enum FeedbackTopic: String, CaseIterable, Equatable, Sendable {
  case question
  case problem
  case idea
}

enum FeedbackReportType: String, Equatable, Sendable {
  case saveFailure
}

/// What a report is about: a piece of content, or a screen without one (main's `screen`).
struct FeedbackContext: Equatable, Sendable {
  let contentID: String?
  let contentKind: FeedbackContentKind?
  let screen: String
  let reportType: FeedbackReportType?

  init(contentID: String, contentKind: FeedbackContentKind, screen: String? = nil) {
    self.contentID = contentID
    self.contentKind = contentKind
    self.screen = screen ?? contentKind.rawValue
    reportType = nil
  }

  init(screen: String, reportType: FeedbackReportType? = nil) {
    contentID = nil
    contentKind = nil
    self.screen = screen
    self.reportType = reportType
  }
}

struct FeedbackSubmission: Equatable, Sendable {
  let context: FeedbackContext?
  let email: String?
  let message: String
  var topic: FeedbackTopic?

  init(
    context: FeedbackContext? = nil, email: String?, message: String, topic: FeedbackTopic? = nil
  ) {
    self.context = context
    self.email = email
    self.message = message
    self.topic = topic
  }
}

enum FeedbackFailure: Error, Equatable, Sendable {
  case network
  case unavailable
  case validation
}

protocol FeedbackAPIClient: Sendable {
  func submit(_ submission: FeedbackSubmission, token: String?) async throws
}

struct FeedbackAPI: FeedbackAPIClient, @unchecked Sendable {
  private let appVersion: String?
  private let clients: APIClientFactory

  init(clients: APIClientFactory, appVersion: String? = currentAppVersion()) {
    self.appVersion = appVersion
    self.clients = clients
  }

  static func live(configuration: AppConfiguration = .current) -> FeedbackAPI {
    FeedbackAPI(
      clients: APIClientFactory.live(baseURL: configuration.apiBaseURL))
  }

  func submit(_ submission: FeedbackSubmission, token: String?) async throws {
    let context = makeContextPayload(submission.context, topic: submission.topic)

    try await perform(token: token) { client in
      let output = try await client.createFeedback(
        .init(
          body: .json(
            .init(
              context: context,
              email: submission.email,
              message: submission.message))))

      switch output {
      case .ok:
        return
      case .badRequest:
        throw FeedbackFailure.validation
      case .forbidden, .internalServerError, .undocumented:
        throw FeedbackFailure.unavailable
      }
    }
  }

  private func perform<Output: Sendable>(
    token: String?,
    operation: @Sendable (Client) async throws -> Output
  ) async throws -> Output {
    do {
      return try await operation(clients.makeClient(token: token))
    } catch {
      if isRequestCancellation(error) {
        throw CancellationError()
      }

      if let failure = error as? FeedbackFailure {
        throw failure
      }

      if isNetworkError(error) {
        throw FeedbackFailure.network
      }

      throw FeedbackFailure.unavailable
    }
  }

  private func makeContextPayload(
    _ context: FeedbackContext?, topic: FeedbackTopic?
  ) -> Components.Schemas.FeedbackSubmission.ContextPayload {
    .init(
      appVersion: appVersion,
      contentId: context?.contentID,
      contentKind: context?.contentKind.map(makeContentKindPayload),
      platform: .ios,
      reportType: context?.reportType.map { _ in .saveFailure },
      screen: context?.screen,
      topic: topic.flatMap { .init(rawValue: $0.rawValue) })
  }

  private func makeContentKindPayload(
    _ kind: FeedbackContentKind
  ) -> Components.Schemas.FeedbackSubmission.ContextPayload.ContentKindPayload {
    switch kind {
    case .chapter: .chapter
    case .course: .course
    case .item: .item
    case .plan: .plan
    case .step: .step
    }
  }

  private func isRequestCancellation(_ error: Error) -> Bool {
    if error is CancellationError {
      return true
    }

    if let urlError = error as? URLError {
      return urlError.code == .cancelled
    }

    if let clientError = error as? ClientError {
      return isRequestCancellation(clientError.underlyingError)
    }

    return false
  }

  private func isNetworkError(_ error: Error) -> Bool {
    if error is URLError {
      return true
    }

    if let clientError = error as? ClientError {
      return isNetworkError(clientError.underlyingError)
    }

    return false
  }
}

func currentAppVersion() -> String? {
  let info = Bundle.main.infoDictionary
  let version = info?["CFBundleShortVersionString"] as? String
  let build = info?["CFBundleVersion"] as? String

  return version.map { version in build.map { "\(version) (\($0))" } ?? version }
}
