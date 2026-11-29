import Foundation
import Observation

/// Core's code language catalog: each language's name and the syntax profile that colors it, under
/// every name writers put after a fence's backticks. It starts from the catalog this build shipped
/// with and the last one our servers sent, so code colors at once and offline, then asks for the
/// current one at launch and again the first time a program names a language it doesn't know. A
/// failed request changes nothing.
@MainActor
@Observable
final class CodeLanguages {
  static let shared = CodeLanguages(
    catalog: CodeLanguageCatalog.bundled.merging(CodeLanguageCatalogFile.saved()))

  private var byName: [String: Entry]
  @ObservationIgnored private var catalog: CodeLanguageCatalog
  @ObservationIgnored private var fetch: (@Sendable () async -> CodeLanguageCatalog?)?
  @ObservationIgnored private var request: Task<Void, Never>?
  @ObservationIgnored private var hasAskedAboutAnUnknownName = false

  private struct Entry {
    let language: CodeLanguageCatalog.Language
    let scanner: CodeScanner
  }

  init(catalog: CodeLanguageCatalog) {
    self.catalog = catalog
    byName = Self.index(catalog)
  }

  /// The language under this name (an id or an alias, in any case), if the catalog has it.
  func language(named name: String?) -> CodeLanguageCatalog.Language? {
    entry(named: name)?.language
  }

  /// Main's `syntaxScanner`: the named language's coloring, or the fallback for a name the catalog
  /// doesn't know or a fence without one.
  func scanner(named name: String?) -> CodeScanner {
    entry(named: name)?.scanner ?? .fallback
  }

  /// Asks our servers for the catalog now and whenever a program names a language it doesn't know.
  func connect(_ fetch: @escaping @Sendable () async -> CodeLanguageCatalog?) {
    self.fetch = fetch
    refresh()
  }

  func use(_ fetched: CodeLanguageCatalog) {
    catalog = catalog.merging(fetched)
    byName = Self.index(catalog)
  }

  private func entry(named name: String?) -> Entry? {
    guard let name, !name.isEmpty else {
      return nil
    }

    if let entry = byName[name.lowercased()] {
      return entry
    }

    if !hasAskedAboutAnUnknownName {
      hasAskedAboutAnUnknownName = true
      // Not while a view draws: the answer changes what it reads.
      Task { self.refresh() }
    }

    return nil
  }

  private func refresh() {
    guard request == nil, let fetch else {
      return
    }

    request = Task {
      if let fetched = await fetch() {
        use(fetched)
      }

      request = nil
    }
  }

  /// Main's `findLanguage` keys each language by its id and aliases as written and looks names up
  /// in lowercase.
  private static func index(_ catalog: CodeLanguageCatalog) -> [String: Entry] {
    var byName: [String: Entry] = [:]

    for language in catalog.languages {
      let entry = Entry(language: language, scanner: CodeScanner.compile(language.syntax))

      for name in [language.id] + language.aliases where byName[name] == nil {
        byName[name] = entry
      }
    }

    return byName
  }
}

extension CodeLanguageCatalog {
  /// The newer catalog's languages replace this one's under the same id; languages only this one
  /// has stay, so a build's own languages keep their color even if a response leaves one out.
  func merging(_ newer: CodeLanguageCatalog?) -> CodeLanguageCatalog {
    guard let newer else {
      return self
    }

    let newIDs = Set(newer.languages.map(\.id))
    return CodeLanguageCatalog(
      languages: newer.languages + languages.filter { !newIDs.contains($0.id) })
  }
}

/// The last catalog our servers sent, kept on the device so the next launch colors with it.
enum CodeLanguageCatalogFile {
  static func saved(at url: URL = defaultURL) -> CodeLanguageCatalog? {
    guard let data = try? Data(contentsOf: url) else {
      return nil
    }

    return try? JSONDecoder().decode(CodeLanguageCatalog.self, from: data)
  }

  static func save(_ catalog: CodeLanguageCatalog, at url: URL = defaultURL) {
    guard let data = try? JSONEncoder().encode(catalog) else {
      return
    }

    try? data.write(to: url, options: .atomic)
  }

  static var defaultURL: URL {
    URL.cachesDirectory.appending(path: "code-languages.json")
  }
}
