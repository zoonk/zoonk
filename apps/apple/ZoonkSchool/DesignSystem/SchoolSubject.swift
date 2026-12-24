import Foundation

/// A place names its own subjects; these are the ones our colors know, and any other takes the plain
/// one.
enum SchoolSubject {
  static func color(of key: String?) -> CourseCategory? {
    switch key {
    case "art", "arts", "music": .arts
    case "computing": .tech
    case "english", "language", "portuguese": .languages
    case "geography": .geography
    case "history": .history
    case "math": .math
    case "physical-education": .health
    case "science": .science
    case "social-studies": .society
    default: nil
    }
  }

  /// What a place calls something, in the reader's language, else the place's own, else English.
  static func name(_ names: [String: String], in languages: [String]) -> String {
    let reader = Locale.appLanguage.language.languageCode?.identifier ?? "en"
    let known = ([reader] + languages + ["en"]).lazy.compactMap { names[$0] }.first { !$0.isEmpty }
    return known ?? names.values.sorted().first ?? ""
  }
}
