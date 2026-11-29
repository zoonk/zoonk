import Foundation

/// Asks our servers for core's code language catalog and keeps the answer for the next launch.
struct CodeLanguageAPI: Sendable {
  let clients: APIClientFactory
  var savedAt = CodeLanguageCatalogFile.defaultURL

  /// Nil when no catalog came back, so what's already there keeps coloring.
  func fetch() async -> CodeLanguageCatalog? {
    let catalog = try? await clients.perform(token: nil) { client in
      switch try await client.listCodeLanguages() {
      case .ok(let response): try response.body.json
      default: throw APIError.unavailable
      }
    }

    if let catalog, !catalog.languages.isEmpty {
      CodeLanguageCatalogFile.save(catalog, at: savedAt)
      return catalog
    }

    return nil
  }
}
