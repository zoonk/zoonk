import Foundation

extension CodeLanguages {
  static let shared = CodeLanguages(
    catalog: CodeLanguageCatalog.bundled.merging(CodeLanguageCatalogFile.saved()))
}

extension CodeHighlight {
  @MainActor
  static func lines(of code: String, language: String?) -> [[Token]] {
    lines(of: code, language: language, languages: .shared)
  }
}

extension CodeRunnerLanguage {
  @MainActor
  init(id: String, descriptor: CodeLanguageDescriptor?) {
    self.init(id: id, descriptor: descriptor, catalog: .shared)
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
