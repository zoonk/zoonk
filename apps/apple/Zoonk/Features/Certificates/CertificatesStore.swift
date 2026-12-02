import Foundation
import Observation

@MainActor
@Observable
final class CertificatesStore {
  /// Newest first. Subscribing issues the locked ones, and a rename draws the pictures again.
  let list: Resource<[OwnedCertificate]>
  /// Only the empty page reads it, as main's does.
  let upNext: Resource<[CertificateUpNext]>

  @ObservationIgnored private let api: any CertificatesAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let saves: LearnerSaves

  init(api: any CertificatesAPIClient, cache: AppCache) {
    self.api = api
    self.cache = cache
    saves = LearnerSaves(cache: cache)
    list = cache.resource(
      audience: .signedIn, domains: [.certificates, .userSession, .userSubscription],
      isEmpty: \.isEmpty
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.list(token: session.bearerToken)
    }
    upNext = cache.resource(
      audience: .signedIn, domains: [.goals, .learningProfile, .userProgress],
      isEmpty: \.isEmpty
    ) { session in
      guard let session else {
        return nil
      }

      return try await api.upNext(token: session.bearerToken)
    }
  }

  /// Nil while the list loads, or until it's read again after the certificate was earned.
  func certificate(code: String) -> OwnedCertificate? {
    list.value?.first { $0.id == code }
  }

  /// A story showed them: they stop coming back with results, and the learner's list gains them.
  func closeMoments(_ codes: [String]) {
    cache.invalidate([.certificates])

    for code in codes {
      Task { await markShown(code) }
    }
  }

  /// `.done([])` while nothing of the goal is finished. Claimed even when the screen that asked
  /// goes away first, which then gets `.obsolete`.
  func claim(goalID: String) async -> MutationResult<[ClaimedCertificate]> {
    await saves.save { [api, cache] in
      await cache.mutate(invalidating: [.certificates, .goals]) { identity in
        try await api.claim(token: identity.bearerToken, goalID: goalID)
      }
    }
  }

  /// A failed mark only means the certificate may show again after the learner's next task. Like
  /// main's, it refreshes nothing: only results show the mark.
  private func markShown(_ code: String) async {
    _ = await cache.mutate { identity in
      try await api.markShown(token: identity.bearerToken, code: code)
    }
  }
}
