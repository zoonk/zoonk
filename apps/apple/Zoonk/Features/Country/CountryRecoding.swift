import Foundation

extension ContentCountry {
  /// The generated row's `allOf` wrapper, whichever schema it came in.
  init?(_ payload: (some Encodable)?) {
    guard let payload, let row = try? PracticeJSON.recode(payload, as: ContentCountry.self) else {
      return nil
    }

    self = row
  }
}

extension [CountryChoice] {
  /// Core's suggestions, whichever schema they came in; one that doesn't read is left out.
  init(suggested: [some Encodable]) {
    self = suggested.compactMap { try? PracticeJSON.recode($0, as: CountryChoice.self) }
  }
}

extension CountryChoice {
  init?(_ payload: (some Encodable)?) {
    guard let payload, let choice = try? PracticeJSON.recode(payload, as: CountryChoice.self)
    else {
      return nil
    }

    self = choice
  }
}

func countryMatches(_ name: String, query: String) -> Bool {
  countryMatches(name, query: query, locale: .current)
}
