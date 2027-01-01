import Foundation

struct JobPlansAPI: Sendable {
  let clients: APIClientFactory

  func prepare(for jobSlug: String, at brandSlug: String, agreed: Bool, token: String)
    async throws -> JobPlanAnswer
  {
    let output = try await clients.perform(token: token) { client in
      try await client.createBrandOpeningGoal(
        path: .init(brandSlug: brandSlug, openingSlug: jobSlug),
        body: .json(
          .init(
            agreed: agreed ? true : nil, language: OnboardingAPI.language,
            timeZone: TimeZone.current.identifier)))
    }

    switch output {
    case .ok: return .started
    case .created: return .started
    case .code402(let response) where try response.body.json.error.code == "PLUS_REQUIRED":
      return .subscriptionNeeded
    case .conflict(let response) where try response.body.json.error.code == "OPENING_CLOSED":
      return .jobClosed
    case .conflict(let response) where try response.body.json.error.code == "CONSENT_NEEDED":
      return .consentNeeded
    case .forbidden(let response): throw OnboardingAPI.error(try response.body.json)
    case .tooManyRequests(let response): throw OnboardingAPI.error(try response.body.json)
    case .unauthorized: throw APIError.unauthorized
    case .notFound: throw APIError.notFound
    default: throw APIError.unavailable
    }
  }
}
