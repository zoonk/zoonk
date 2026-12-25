import Foundation

/// Main's `useFormatRange`: "450–570" with the language's own dash, one value when the ends read
/// alike. Its ends come already written.
func rangeText(_ low: String, _ high: String) -> String {
  low == high
    ? low
    : String(
      localized: "\(low)–\(high)", table: "DesignSystem", locale: .appLanguage,
      comment: "A range, such as “610–680” or “B1–B2”: its low end, then its high one")
}
