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
  /// Its address works in any language it's written in, and opens it in `language` when it has it.
  func lesson(at place: CompanyLessonPlace, language: String) async throws -> CompanyLesson
  /// Its address works as a lesson's does. A lesson by itself comes back too, as a course of one.
  func course(slug: String, brandSlug: String, language: String) async throws -> CompanyCourse
  func lessonWords(slug: String, language: String) async throws -> CompanyLessonWords
  /// `token` for someone with a session: a company can see the name of someone who agreed to it.
  func count(
    _ moment: CompanyLessonVisit.Moment, lessonID: String, brandSlug: String, token: String?
  ) async throws
  /// Sends the company what a visitor of its page looked for. Nothing says who sent it.
  func ask(_ words: String, brandSlug: String, language: String) async throws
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
