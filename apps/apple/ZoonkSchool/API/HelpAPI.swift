import Foundation
import ZoonkSchoolsAPI

/// What an adult writes to Zoonk's team, about the school on the screen. The server knows the email of
/// whoever is signed in, so it isn't sent.
struct HelpAPI: FeedbackAPIClient {
  let client: SchoolsClient
  let cache: SchoolCache
  let schoolID: String?

  func submit(_ submission: FeedbackSubmission, token: String?) async throws {
    try await write(submission)
  }

  @MainActor
  private func write(_ submission: FeedbackSubmission) async throws {
    let answer = await cache.change { session in
      _ = try await client.ask(session) {
        try await $0.writeToZoonk(
          body: .json(
            .init(
              message: submission.message, schoolId: schoolID,
              topic: submission.topic.flatMap { .init(rawValue: $0.rawValue) }, platform: .ios))
        ).ok
      }
    }

    switch answer {
    case .done(.done): return
    case .failed(.network): throw FeedbackFailure.network
    case .obsolete: throw CancellationError()
    case .done, .failed: throw FeedbackFailure.unavailable
    }
  }
}
