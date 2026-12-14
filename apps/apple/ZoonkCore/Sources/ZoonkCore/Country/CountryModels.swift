import Foundation

/// A country as core names it, in the language of whatever asked for it.
public struct CountryChoice: Decodable, Equatable, Hashable, Identifiable, Sendable {
  public let code: String
  public let name: String
  /// Where the learner says they live.
  public var isHome = false

  public var id: String { code }

  private enum CodingKeys: String, CodingKey {
    case code, name, tag
  }

  public init(code: String, name: String, isHome: Bool = false) {
    self.code = code
    self.name = name
    self.isHome = isHome
  }

  public init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    code = try container.decode(String.self, forKey: .code)
    name = try container.decode(String.self, forKey: .name)
    isHome = try container.decodeIfPresent(String.self, forKey: .tag) == "home"
  }
}

/// The country a goal's or a course's content is about, or an exam's country.
public struct ContentCountry: Codable, Equatable, Sendable {
  public let code: String
  public let name: String
  public let kind: Kind
  public let editable: Bool
  public let source: Source
  public var rebuild: Rebuild

  public enum Kind: String, Codable, Sendable {
    case content
    case exam
  }

  public enum Source: String, Codable, Sendable {
    case said
    case home
    case picked
    case `default`
  }

  public enum Rebuild: String, Codable, Sendable {
    case none
    case preparing
    case failed
  }

  public init(
    code: String, name: String, kind: Kind, editable: Bool, source: Source, rebuild: Rebuild
  ) {
    self.code = code
    self.name = name
    self.kind = kind
    self.editable = editable
    self.source = source
    self.rebuild = rebuild
  }
}

/// Main's search: case and accents don't matter, and the text matches from the start of any word,
/// so "uni" finds both Estados Unidos and Reino Unido.
public func countryMatches(_ name: String, query: String, locale: Locale) -> Bool {
  let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive]
  let folded = name.folding(options: options, locale: locale)
  let wanted = query.trimmingCharacters(in: .whitespaces).folding(options: options, locale: locale)

  guard !wanted.isEmpty else {
    return true
  }

  var index = folded.startIndex

  while index < folded.endIndex {
    let startsWord =
      index == folded.startIndex || !folded[folded.index(before: index)].isLetter
    if startsWord, folded[index...].hasPrefix(wanted) {
      return true
    }

    index = folded.index(after: index)
  }

  return false
}
