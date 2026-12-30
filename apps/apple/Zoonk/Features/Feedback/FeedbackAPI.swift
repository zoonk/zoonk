import Foundation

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

    do {
      try await clients.perform(token: token) { client in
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
    } catch APIError.network {
      throw FeedbackFailure.network
    } catch is APIError {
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
      reportType: context?.reportType.map { type in
        switch type {
        case .birthYear: .birthYear
        case .saveFailure: .saveFailure
        }
      },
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
}

func currentAppVersion() -> String? {
  let info = Bundle.main.infoDictionary
  let version = info?["CFBundleShortVersionString"] as? String
  let build = info?["CFBundleVersion"] as? String

  return version.map { version in build.map { "\(version) (\($0))" } ?? version }
}
