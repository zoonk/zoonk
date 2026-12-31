import Foundation

public enum FollowAnswer: Equatable, Sendable {
  /// Nothing was saved: the person has to accept what the company sees first.
  case agreementNeeded
  case saved
}

public protocol BrandsAPIClient: Sendable {
  /// A page of every brand, or of those `query` finds by their name or a product's.
  func list(
    language: String, query: String?, cursor: String?, limit: Int
  ) async throws -> BrandListPage
  func product(slug: String, brandSlug: String, language: String) async throws -> BrandProduct
  func knownLines(token: String, openingID: String) async throws -> Set<String>
  func profile(slug: String, language: String) async throws -> BrandProfile
  /// The course at an address on a company's page, in `language` when it's written in it.
  func course(slug: String, brandSlug: String, language: String) async throws -> BrandCourse
  /// The jobs a company takes applications for now.
  func jobs(slug: String) async throws -> [BrandJobSummary]
  func job(slug: String, brandSlug: String, language: String) async throws -> BrandJob
  func followed(token: String, language: String) async throws -> FollowedBrands
  func news(token: String, language: String) async throws -> FollowedBrand?
  func follow(token: String, target: FollowTarget) async throws -> BrandFollow
  func setFollow(token: String, target: FollowTarget, agreed: Bool) async throws -> FollowAnswer
  func unfollow(token: String, target: FollowTarget) async throws
  /// The companies the person agreed to share their details with.
  func sharing(token: String) async throws -> [Brand]
  func stopSharing(token: String, brandID: Brand.ID) async throws
  func markNewsSeen(token: String, target: FollowTarget) async throws
}
