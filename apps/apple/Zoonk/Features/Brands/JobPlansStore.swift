import Foundation

enum JobPlanAnswer: Equatable, Sendable {
  /// The company sees who prepares for its jobs, and the person hasn't accepted that yet.
  case consentNeeded
  case started
  /// The company closed the job meanwhile.
  case jobClosed
  /// The company doesn't pay for this job's plans, so it takes the person's own subscription.
  case subscriptionNeeded
}

@MainActor
@Observable
final class JobPlansStore {
  @ObservationIgnored private let api: JobPlansAPI
  @ObservationIgnored private let cache: AppCache

  init(api: JobPlansAPI, cache: AppCache) {
    self.api = api
    self.cache = cache
  }

  /// Starts the plan that prepares the person for a job, or opens the one they have. It takes an
  /// account, so someone without a session is asked for one with nothing sent.
  func prepare(for jobSlug: String, at brandSlug: String, agreed: Bool) async throws
    -> JobPlanAnswer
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
}
