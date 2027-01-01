import Foundation
import Observation

@MainActor
@Observable
public final class BrandsStore {
  /// Public content changes rarely; pull to refresh fetches it sooner.
  private static let publicMaxAge = Duration.seconds(60 * 60)

  private static let pageSize = 100
  private static let suggested = 6

  public private(set) var isLoadingMore = false
  /// The page of `list` that didn't load.
  private var failedCursor: String?

  /// The brands anyone can open, for someone without a session. `loadMore()` adds the next page.
  @ObservationIgnored public let list: Resource<BrandListPage>
  @ObservationIgnored public let followed: Resource<FollowedBrands>
  /// The one new thing Today shows from a followed brand; empty without one.
  @ObservationIgnored public let news: Resource<FollowedBrand>

  /// The companies that see the person, or will again once they pay; empty without one.
  @ObservationIgnored public let sharing: Resource<[Brand]>

  @ObservationIgnored public let finishedLessons: FinishedCompanyLessons
  @ObservationIgnored private let leftLessons: LeftCompanyLessons

  @ObservationIgnored private let api: any BrandsAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let language: String
  @ObservationIgnored private let saves: LearnerSaves
  @ObservationIgnored private var products: [PageKey: Resource<BrandProduct>] = [:]
  @ObservationIgnored private var learned: [String: Resource<Set<String>>] = [:]
  @ObservationIgnored private var lessons: [CompanyLessonPlace: Resource<CompanyLesson>] = [:]
  @ObservationIgnored private var courses: [PageKey: Resource<CompanyCourse>] = [:]
  @ObservationIgnored private var lessonWords: [String: Resource<CompanyLessonWords>] = [:]
  @ObservationIgnored private var follows: [FollowTarget: Resource<BrandFollow>] = [:]
  @ObservationIgnored private var jobLists: [String: Resource<[BrandJobSummary]>] = [:]
  @ObservationIgnored private var jobs: [PageKey: Resource<BrandJob>] = [:]
  @ObservationIgnored private var profiles: [String: Resource<BrandProfile>] = [:]
  @ObservationIgnored private var searches: [String: Resource<[Brand]>] = [:]
  @ObservationIgnored private var suggestions: [String: Resource<[Brand]>] = [:]

  private struct PageKey: Hashable {
    let brandSlug: String
    let slug: String
  }

  public init(
    api: any BrandsAPIClient, language: String, cache: AppCache,
    finishedLessons: FinishedCompanyLessons, leftLessons: LeftCompanyLessons
  ) {
    self.finishedLessons = finishedLessons
    self.leftLessons = leftLessons
    self.api = api
    self.cache = cache
    self.language = language
    saves = LearnerSaves(cache: cache)

    list = cache.resource(
      audience: .everyone, maxAge: Self.publicMaxAge, isEmpty: \.brands.isEmpty
    ) { _ in
      try await api.list(
        language: language, query: nil, cursor: nil, limit: Self.pageSize)
    }

    followed = cache.resource(
      audience: .signedIn, domains: [.followedBrands], isEmpty: \.all.isEmpty
    ) { session in
      guard let session else { return nil }
      return try await api.followed(token: session.bearerToken, language: language)
    }

    news = cache.resource(audience: .signedIn, domains: [.followedBrands]) { session in
      guard let session else { return nil }
      return try await api.news(token: session.bearerToken, language: language)
    }

    sharing = cache.resource(
      audience: .signedIn, domains: [.followedBrands], isEmpty: \.isEmpty
    ) { session in
      guard let session else { return nil }
      return try await api.sharing(token: session.bearerToken)
    }
  }

  public var loadMoreFailed: Bool {
    failedCursor != nil && failedCursor == list.value?.nextCursor
  }

  /// A later page that fails leaves the ones already shown.
  public func loadMore() async {
    guard !isLoadingMore, let cursor = list.value?.nextCursor else { return }

    isLoadingMore = true
    failedCursor = nil
    defer { isLoadingMore = false }

    let failure = await list.addPage {
      try await api.list(
        language: language, query: nil, cursor: cursor, limit: Self.pageSize)
    } append: { current, next in
      var shown = Set(current.brands.map(\.id))
      current = BrandListPage(
        brands: current.brands + next.brands.filter { shown.insert($0.id).inserted },
        nextCursor: next.nextCursor)
    }

    if failure != nil {
      failedCursor = cursor
    }
  }

  public func product(slug: String, brandSlug: String) -> Resource<BrandProduct> {
    products.kept(PageKey(brandSlug: brandSlug, slug: slug)) {
      cache.resource(audience: .everyone, maxAge: Self.publicMaxAge) { [api, language] _ in
        try await api.product(slug: slug, brandSlug: brandSlug, language: language)
      }
    }
  }

  public func knownLines(openingID: String) -> Resource<Set<String>> {
    learned.kept(openingID) {
      cache.resource(audience: .signedIn, domains: [.userProgress, .learnerModel]) {
        [api] session in
        guard let session else { return nil }
        return try await api.knownLines(token: session.bearerToken, openingID: openingID)
      }
    }
  }

  public func profile(slug: String) -> Resource<BrandProfile> {
    profiles.kept(slug) {
      cache.resource(audience: .everyone, maxAge: Self.publicMaxAge) { [api, language] _ in
        try await api.profile(slug: slug, language: language)
      }
    }
  }

  public func lesson(at place: CompanyLessonPlace) -> Resource<CompanyLesson> {
    lessons.kept(place) {
      cache.resource(audience: .everyone, maxAge: Self.publicMaxAge) { [api, language] _ in
        try await api.lesson(at: place, language: language)
      }
    }
  }

  public func lessonWords(brandSlug: String) -> Resource<CompanyLessonWords> {
    lessonWords.kept(brandSlug) {
      cache.resource(audience: .everyone, maxAge: Self.publicMaxAge) { [api, language] _ in
        try await api.lessonWords(slug: brandSlug, language: language)
      }
    }
  }

  /// What a course's address opens. A course the profile holds opens at once; an address in another
  /// language isn't among those, so it's looked up.
  public func opening(ofCourse slug: String, brandSlug: String) -> CompanyCourseOpening {
    let read = course(slug: slug, brandSlug: brandSlug)

    if let course = held(course: slug, brandSlug: brandSlug) ?? read.value {
      if course.isCourse { return .course(course) }
      // The profile can still list a lesson that left, and opening it again would only lead back here.
      let single = lesson(at: CompanyLessonPlace(brandSlug: brandSlug, courseSlug: slug))
      return single.state == .failed(.notFound) ? .gone : .lesson
    }

    if read.state == .failed(.notFound) { return .gone }
    return read.lastReadFailed ? .failed : .loading
  }

  public func reads(ofCourse slug: String, brandSlug: String) -> [any CachedResource] {
    held(course: slug, brandSlug: brandSlug) == nil
      ? [course(slug: slug, brandSlug: brandSlug)] : [profile(slug: brandSlug)]
  }

  private func held(course slug: String, brandSlug: String) -> CompanyCourse? {
    profile(slug: brandSlug).value?.finder.lessons.first { $0.slug == slug }
  }

  private func course(slug: String, brandSlug: String) -> Resource<CompanyCourse> {
    courses.kept(PageKey(brandSlug: brandSlug, slug: slug)) {
      cache.resource(audience: .everyone, maxAge: Self.publicMaxAge) { [api, language] _ in
        try await api.course(slug: slug, brandSlug: brandSlug, language: language)
      }
    }
  }

  /// A new visit to a lesson. What it counts for the company is never waited for or sent again.
  public func play(_ lesson: CompanyLesson) -> CompanyLessonPlay {
    let visit = CompanyLessonVisit { [api, cache] moment in
      let token = cache.session.authenticatedSession?.bearerToken
      Task {
        try? await api.count(
          moment, lessonID: lesson.id, brandSlug: lesson.brand.slug, token: token)
      }
    }
    return CompanyLessonPlay(
      lesson: lesson, finished: finishedLessons, left: leftLessons, visit: visit)
  }

  /// False when it didn't go through. Once sent it goes on, whatever happens to the page.
  public func ask(_ words: String, brandSlug: String) async -> Bool {
    await Task { [api, language] in
      do {
        try await api.ask(words, brandSlug: brandSlug, language: language)
        return true
      } catch {
        return false
      }
    }.value
  }

  public func jobs(brandSlug: String) -> Resource<[BrandJobSummary]> {
    jobLists.kept(brandSlug) {
      cache.resource(audience: .everyone, isEmpty: \.isEmpty) { [api] _ in
        try await api.jobs(slug: brandSlug)
      }
    }
  }

  public func job(slug: String, brandSlug: String) -> Resource<BrandJob> {
    let key = PageKey(brandSlug: brandSlug, slug: slug)

    return jobs.kept(key) {
      cache.resource(audience: .everyone) { [api, language] _ in
        try await api.job(slug: slug, brandSlug: brandSlug, language: language)
      }
    }
  }

  /// The brand as a list already showed it, so its page opens on its name and mark.
  public func known(slug: String) -> Brand? {
    let listed = (followed.value?.all ?? []) + (list.value?.brands ?? [])
    return profile(slug: slug).value?.brand ?? listed.first { $0.slug == slug }
      ?? news.value.map(\.brand).flatMap { $0.slug == slug ? $0 : nil }
  }

  /// The brands `words` finds for someone without a session: `list` carries no product names, and
  /// may not have loaded them all.
  public func search(_ words: String) -> Resource<[Brand]> {
    searches.kept(words) {
      cache.resource(audience: .everyone, maxAge: Self.publicMaxAge) { [api, language] _ in
        var results: [Brand] = []
        var seen = Set<Brand.ID>()
        var cursor: String?
        repeat {
          try Task.checkCancellation()
          let page = try await api.list(
            language: language, query: words, cursor: cursor, limit: Self.pageSize)
          results += page.brands.filter { seen.insert($0.id).inserted }
          cursor = page.nextCursor
        } while cursor != nil
        return results
      }
    }
  }

  /// The first few brands `words` finds, for a field that offers them as someone types.
  public func suggestions(_ words: String) -> Resource<[Brand]> {
    suggestions.kept(words) {
      cache.resource(audience: .everyone, maxAge: Self.publicMaxAge) { [api, language] _ in
        try await api.list(
          language: language, query: words, cursor: nil, limit: Self.suggested
        ).brands
      }
    }
  }

  /// The follow on a brand or product page.
  public func followState(id: FollowTarget) -> Resource<BrandFollow> {
    follows.kept(id) {
      cache.resource(audience: .signedIn, domains: [.followedBrands]) { [api] session in
        guard let session else { return nil }
        return try await api.follow(token: session.bearerToken, target: id)
      }
    }
  }

  /// Nil until something read it: a press finds out by itself.
  public func follow(of id: FollowTarget) -> BrandFollow? {
    if let state = followState(id: id).value { return state }
    guard followed.value?.following.contains(where: { $0.id == id }) == true else { return nil }
    return BrandFollow(isFollowing: true, needsAgreement: false)
  }

  /// `agreed` once the person accepted that the company sees their name and email.
  public func setFollow(_ id: FollowTarget, agreed: Bool) async -> MutationResult<FollowAnswer> {
    await saves.save { [self] in
      let result = await cache.mutate { identity in
        try await api.setFollow(token: identity.bearerToken, target: id, agreed: agreed)
      }

      switch result {
      case .done(.saved): show(id, following: true)
      case .done(.agreementNeeded):
        followState(id: id).update { _ in BrandFollow(isFollowing: false, needsAgreement: true) }
      case .failed, .obsolete: break
      }

      return result
    }
  }

  public func unfollow(_ id: FollowTarget) async -> MutationResult<Void> {
    await saves.save { [self] in
      let result = await cache.mutate { identity in
        try await api.unfollow(token: identity.bearerToken, target: id)
      }

      if case .done = result {
        show(id, following: false)
      }

      return result
    }
  }

  /// The company stops seeing the person, which also unfollows it. Their plans stay.
  public func stopSharing(_ id: Brand.ID) async -> MutationResult<Void> {
    await saves.save { [self] in
      let result = await cache.mutate { identity in
        try await api.stopSharing(token: identity.bearerToken, brandID: id)
      }

      if case .done = result {
        sharing.update { $0.filter { $0.id != id } }
        cache.invalidate([.followedBrands])
      }

      return result
    }
  }

  /// The person opened what's new from a brand. A mark that doesn't save only means its dot stays.
  public func openNews(_ id: FollowTarget) {
    Task {
      let result = await cache.mutate { identity in
        try await api.markNewsSeen(token: identity.bearerToken, target: id)
      }

      if case .done = result {
        followed.update { brands in
          var seen = brands
          for index in seen.following.indices where seen.following[index].id == id {
            seen.following[index].isNew = false
          }
          return seen
        }
        news.invalidate()
      }
    }
  }

  private func show(_ id: FollowTarget, following: Bool) {
    let state = followState(id: id)
    state.update { _ in BrandFollow(isFollowing: following, needsAgreement: false) }
    // The agreement covers all of the company's pages, and ends with the last follow.
    cache.invalidate([.followedBrands])
  }
}
