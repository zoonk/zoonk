import Foundation
import Observation

/// Study reminders and the newsletter follow the app's language when the learner switches it on this
/// device: the app's language is compared with the last one this learner used here. Another language
/// on another device is no switch, and leaves them as they are.
@MainActor
@Observable
final class MessageLanguage {
  @ObservationIgnored private let clients: APIClientFactory
  @ObservationIgnored private let cache: AppCache
  @ObservationIgnored private let defaults: UserDefaults

  init(clients: APIClientFactory, cache: AppCache, defaults: UserDefaults = .standard) {
    self.clients = clients
    self.cache = cache
    self.defaults = defaults
  }

  /// A switch that didn't save is tried again the next time the app opens or comes back.
  func followApp() async {
    guard let learner = cache.session.account?.user.id else {
      return
    }

    let language = currentCourseCatalogLanguage()
    let key = "messageLanguage.\(learner)"

    guard let last = defaults.string(forKey: key) else {
      defaults.set(language, forKey: key)
      return
    }

    guard last != language else {
      return
    }

    let saved = await cache.mutate { [clients] identity in
      try await clients.perform(token: identity.bearerToken) { client in
        switch try await client.setCurrentUserMessageLanguage(
          body: .json(.init(locale: .init(rawValue: language) ?? .en)))
        {
        case .noContent: return
        case .unauthorized: throw APIError.unauthorized
        default: throw APIError.unavailable
        }
      }
    }

    if case .done = saved {
      defaults.set(language, forKey: key)
    }
  }
}
