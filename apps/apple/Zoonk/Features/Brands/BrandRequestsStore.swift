import Foundation
import Observation

/// A request's reading and its plan start only from these calls, which a person's tap makes.
@MainActor
@Observable
final class BrandRequestsStore {
  @ObservationIgnored private let api: BrandRequestsAPI
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private var requests: [String: Resource<BrandRequest>] = [:]

  init(api: BrandRequestsAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
  }

  func request(id: String) -> Resource<BrandRequest> {
    if let resource = requests[id] {
      return resource
    }

    let resource: Resource<BrandRequest> = cache.resource(audience: .signedIn) { [api] session in
      guard let session else { return nil }
      return try await api.read(id: id, token: session.bearerToken)
    }
    requests[id] = resource
    return resource
  }

  /// A visitor becomes a guest first, so what they ask is theirs and moves to their account.
  func send(
    _ words: String, files: [BrandRequest.File], to brandSlug: String,
    replacing: BrandRequest? = nil
  ) async throws -> BrandRequest {
    guard await cache.session.continueAsGuest() else {
      throw OnboardingError.failed(.unauthorized)
    }

    return try await cache.onboardingWrite(invalidating: [.allowance]) { [api] identity in
      try await api.send(
        words, files: files, to: brandSlug, replacing: replacing, token: identity.bearerToken)
    }
  }

  func readAgain(id: String) async throws -> BrandRequest {
    let restarted = try await cache.onboardingWrite(invalidating: [.allowance]) {
      [api] identity in
      try await api.readAgain(id: id, token: identity.bearerToken)
    }

    request(id: id).update { _ in restarted }
    return restarted
  }

  /// Starts the plan that prepares the person for a job, or opens the one they have. It takes an
  /// account, so someone without a session is asked for one with nothing sent.
  func prepare(for jobSlug: String, at brandSlug: String, agreed: Bool) async throws
    -> BrandPlanStart
  {
    guard cache.session.authenticatedSession != nil else {
      throw OnboardingError.signUpRequired
    }

    return try await cache.onboardingWrite(
      invalidating: [.goals, .learningProfile, .allowance, .followedBrands]
    ) { [api] identity in
      try await api.prepare(
        for: jobSlug, at: brandSlug, agreed: agreed, token: identity.bearerToken)
    }
  }

  /// Starts the plan and makes it the current goal. `agreed` also accepts what the company sees,
  /// which following it shares too.
  func start(id: String, agreed: Bool = false) async throws -> BrandPlanStart {
    try await cache.onboardingWrite(
      invalidating: [.goals, .learningProfile, .allowance, .followedBrands]
    ) { [api] identity in
      try await api.start(id: id, agreed: agreed, token: identity.bearerToken)
    }
  }
}
