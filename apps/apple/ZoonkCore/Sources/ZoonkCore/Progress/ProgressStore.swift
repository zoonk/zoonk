import Foundation
import Observation

@MainActor
@Observable
public final class ProgressStore {
  public let activity: Resource<ActivityProgress>
  public let energy: Resource<EnergyProgress>
  public let level: Resource<LevelProgress>
  public let patterns: Resource<ScorePatterns>
  public let score: Resource<ScoreProgress>

  public init(api: any ProgressAPIClient, cache: AppCache) {
    func progress<Value: Equatable & Sendable>(
      _ load: @escaping (String) async throws -> Value?
    ) -> Resource<Value> {
      cache.resource(audience: .signedIn, domains: [.userProgress]) { session in
        guard let session else {
          return nil
        }

        return try await load(session.bearerToken)
      }
    }

    activity = progress { try await api.getActivity(token: $0) }
    energy = progress { try await api.getEnergy(token: $0) }
    level = progress { try await api.getLevel(token: $0) }
    patterns = progress { try await api.getScorePatterns(token: $0) }
    score = progress { try await api.getScore(token: $0) }
  }
}
