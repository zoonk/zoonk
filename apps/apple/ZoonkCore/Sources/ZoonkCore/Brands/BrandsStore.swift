import Foundation
import Observation

@MainActor
@Observable
public final class BrandsStore {
  /// Public content changes rarely; pull to refresh fetches it sooner.
  private static let publicMaxAge = Duration.seconds(60 * 60)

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

  @ObservationIgnored private let api: any BrandsAPIClient
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let language: String
  @ObservationIgnored private let saves: LearnerSaves
  @ObservationIgnored private var courses: [CourseKey: Resource<BrandCourse>] = [:]
  @ObservationIgnored private var follows: [Brand.ID: Resource<BrandFollow>] = [:]
  @ObservationIgnored private var jobLists: [String: Resource<[BrandJobSummary]>] = [:]
  @ObservationIgnored private var jobs: [JobKey: Resource<BrandJob>] = [:]
  @ObservationIgnored private var profiles: [String: Resource<BrandProfile>] = [:]
  @ObservationIgnored private var searches: [String: Resource<[Brand]>] = [:]

  private struct CourseKey: Hashable {
    let brandSlug: String
    let slug: String
  }

  private struct JobKey: Hashable {
    let brandSlug: String
    let slug: String
  }

  public init(api: any BrandsAPIClient, language: String, cache: AppCache) {
    self.api = api
    self.cache = cache
    self.language = language
    saves = LearnerSaves(cache: cache)

    list = cache.resource(
      audience: .everyone, maxAge: Self.publicMaxAge, isEmpty: \.brands.isEmpty
    ) { _ in
      try await api.list(language: language, query: nil, cursor: nil)
    }

    followed = cache.resource(
      audience: .signedIn, domains: [.followedBrands], isEmpty: \.isEmpty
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

    let revision = list.revision
    isLoadingMore = true
    failedCursor = nil
    defer { isLoadingMore = false }

    do {
      let next = try await api.list(language: language, query: nil, cursor: cursor)

      guard list.revision == revision else { return }

      list.update { current in
        var shown = Set(current.brands.map(\.id))
        return BrandListPage(
          brands: current.brands + next.brands.filter { shown.insert($0.id).inserted },
          nextCursor: next.nextCursor)
      }
    } catch {
      guard list.revision == revision, !(apiError(from: error) is CancellationError) else { return }

      failedCursor = cursor
    }
  }

  public func profile(slug: String) -> Resource<BrandProfile> {
    if let resource = profiles[slug] {
      return resource
    }

    let resource: Resource<BrandProfile> = cache.resource(
      audience: .everyone, maxAge: Self.publicMaxAge
    ) { [api, language] _ in
      try await api.profile(slug: slug, language: language)
    }
    profiles[slug] = resource
    return resource
  }

  /// What a course's address opens. A course the profile holds opens at once; an address in another
  /// language isn't among those, so it's looked up.
  public func opening(ofCourse slug: String, brandSlug: String) -> BrandCourseOpening {
    guard let profile = profile(slug: brandSlug).value else { return .company }

    let read = course(slug: slug, brandSlug: brandSlug)

    if let course = profile.ownCourses.first(where: { $0.slug == slug }) ?? read.value {
      return .course(course, profile.brand)
    }

    if read.state == .failed(.notFound) { return .company }
    return read.lastReadFailed ? .failed : .loading
  }

  /// What a course's screen reads: its own read only once the profile is there without it.
  public func reads(ofCourse slug: String, brandSlug: String) -> [any CachedResource] {
    let profile = profile(slug: brandSlug)

    guard let loaded = profile.value, !loaded.ownCourses.contains(where: { $0.slug == slug })
    else { return [profile] }

    return [profile, course(slug: slug, brandSlug: brandSlug)]
  }

  private func course(slug: String, brandSlug: String) -> Resource<BrandCourse> {
    let key = CourseKey(brandSlug: brandSlug, slug: slug)

    if let resource = courses[key] {
      return resource
    }

    let resource: Resource<BrandCourse> = cache.resource(
      audience: .everyone, maxAge: Self.publicMaxAge
    ) { [api, language] _ in
      try await api.course(slug: slug, brandSlug: brandSlug, language: language)
    }
    courses[key] = resource
    return resource
  }

  public func jobs(brandSlug: String) -> Resource<[BrandJobSummary]> {
    if let resource = jobLists[brandSlug] {
      return resource
    }

    let resource: Resource<[BrandJobSummary]> = cache.resource(
      audience: .everyone, isEmpty: \.isEmpty
    ) { [api] _ in
      try await api.jobs(slug: brandSlug)
    }
    jobLists[brandSlug] = resource
    return resource
  }

  public func job(slug: String, brandSlug: String) -> Resource<BrandJob> {
    let key = JobKey(brandSlug: brandSlug, slug: slug)

    if let resource = jobs[key] {
      return resource
    }

    let resource: Resource<BrandJob> = cache.resource(audience: .everyone) { [api, language] _ in
      try await api.job(slug: slug, brandSlug: brandSlug, language: language)
    }
    jobs[key] = resource
    return resource
  }

  /// The brand as a list already showed it, so its page opens on its name and mark.
  public func known(slug: String) -> Brand? {
    let listed = (followed.value?.brands ?? []) + (list.value?.brands ?? [])
    return profile(slug: slug).value?.brand ?? listed.first { $0.slug == slug }
      ?? news.value.map(\.brand).flatMap { $0.slug == slug ? $0 : nil }
  }

  /// The brands `words` finds for someone without a session: `list` carries no product names, and
  /// may not have loaded them all.
  public func search(_ words: String) -> Resource<[Brand]> {
    if let resource = searches[words] {
      return resource
    }

    let resource: Resource<[Brand]> = cache.resource(
      audience: .everyone, maxAge: Self.publicMaxAge
    ) { [api, language] _ in
      try await api.list(language: language, query: words, cursor: nil).brands
    }
    searches[words] = resource
    return resource
  }

  /// Read on a brand's own page.
  public func followState(id: Brand.ID) -> Resource<BrandFollow> {
    if let resource = follows[id] {
      return resource
    }

    let resource: Resource<BrandFollow> = cache.resource(
      audience: .signedIn, domains: [.followedBrands]
    ) { [api] session in
      guard let session else { return nil }
      return try await api.follow(token: session.bearerToken, brandID: id)
    }
    follows[id] = resource
    return resource
  }

  /// Nil until something read it: a press finds out by itself.
  public func follow(of id: Brand.ID) -> BrandFollow? {
    followState(id: id).value ?? followed.value?.follow(of: id)
  }

  /// `agreed` once the person accepted that the company sees their name and email.
  public func setFollow(_ id: Brand.ID, agreed: Bool) async -> MutationResult<FollowAnswer> {
    await saves.save { [self] in
      let result = await cache.mutate { identity in
        try await api.setFollow(token: identity.bearerToken, brandID: id, agreed: agreed)
      }

      switch result {
      case .done(.saved): show(id) { $0 = BrandFollow(isFollowing: true, needsAgreement: false) }
      case .done(.agreementNeeded): show(id) { $0.needsAgreement = true }
      case .failed, .obsolete: break
      }

      return result
    }
  }

  public func unfollow(_ id: Brand.ID) async -> MutationResult<Void> {
    await saves.save { [self] in
      let result = await cache.mutate { identity in
        try await api.unfollow(token: identity.bearerToken, brandID: id)
      }

      if case .done = result {
        // Unfollowing takes the agreement back, so the next follow may need it again.
        show(id) { $0.isFollowing = false }
        followState(id: id).invalidate()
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
  public func openNews(_ id: Brand.ID) {
    Task {
      let result = await cache.mutate { identity in
        try await api.markNewsSeen(token: identity.bearerToken, brandID: id)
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

  /// A brand followed from the list stays on its row until the list is opened again, so nothing
  /// moves under the press.
  private func show(_ id: Brand.ID, _ change: (inout BrandFollow) -> Void) {
    followed.update { brands in
      var changed = brands
      for index in changed.more.indices where changed.more[index].id == id {
        change(&changed.more[index].follow)
      }
      return changed
    }
    followed.invalidate(rereadsWhileShown: false)
    sharing.invalidate()

    followState(id: id).update { state in
      var changed = state
      change(&changed)
      return changed
    }

    news.invalidate()
  }
}
