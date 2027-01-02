/// `.loading` is only the first load: revalidating keeps `.loaded` or `.empty`, and a failed
/// refresh keeps the content.
public enum LoadState<Value: Equatable & Sendable>: Equatable, Sendable {
  case idle
  case loading
  case loaded(Value)
  case empty
  case failed(APIError)

  public var hasContent: Bool {
    switch self {
    case .loaded, .empty:
      true
    case .idle, .loading, .failed:
      false
    }
  }
}

/// Mirrors main's cache tags in `packages/core/src/cache/tags.ts`.
public enum DataDomain: Hashable, Sendable {
  case allowance
  case buddyConversations
  case certificates
  /// The brands the learner follows, what's new from them and what following shares.
  case followedBrands
  case goals
  case learnerModel
  case learningProfile
  case lessonProgress(String)
  case memory
  case newsletter
  /// The learner's own maps, which main reads uncached: only this app's writes change them here.
  case ownMindMaps
  case myPage, pageMission, publicPages, pageAddress, followedPeople, blockedPeople
  case passkeys
  case savedLessons
  case savedMindMaps
  /// One of a school's, which Zoonk School names.
  case school(String)
  case studyReminder
  case userProgress
  case userSession
  case userSubscription
}

public enum ResourceAudience: Sendable {
  /// Kept across sessions.
  case everyone
  /// Public but personalized for a signed-in reader, so dropped when the session changes.
  case viewer
  /// Idle while signed out; dropped when the session changes.
  case signedIn
}
