import Foundation

public protocol ProgressAPIClient {
  func getActivity(token: String) async throws -> ActivityProgress
  func getEnergy(token: String) async throws -> EnergyProgress?
  func getLevel(token: String) async throws -> LevelProgress?
  func getScore(token: String) async throws -> ScoreProgress?
  func getScorePatterns(token: String) async throws -> ScorePatterns?
}
