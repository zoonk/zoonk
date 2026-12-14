import Foundation

private let supportedCourseCatalogLanguages = Set([
  "de", "en", "es", "fr", "it", "ja", "ko", "pl", "pt", "tr",
])

public func formattingLocale(_ language: String) -> Locale {
  Locale(identifier: language == "es" ? "es_MX" : language)
}

public func courseCatalogLanguage(preferredLocalizations: [String]) -> String {
  preferredLocalizations
    .lazy
    .map(baseLanguage)
    .first(where: supportedCourseCatalogLanguages.contains) ?? "en"
}

public func baseLanguage(_ localization: String) -> String {
  localization
    .lowercased()
    .split(whereSeparator: { $0 == "-" || $0 == "_" })
    .first
    .map(String.init) ?? ""
}
