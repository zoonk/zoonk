import Foundation

/// Which students something is about, by what they're called in their class. Past the first few, the rest
/// are a number.
enum StudentNames {
  /// As the cover of a class's students names them.
  static let fewest = 3

  static func words(_ names: [String], most: Int = 6) -> String {
    let more = names.count - most
    let rest =
      more > 0
      ? [
        String(
          localized: "\(more) others", table: "Teacher",
          comment: "Ends a list of a few names, such as “Isaac, Kira and 2 others”.")
      ] : []
    return (names.prefix(most) + rest).formatted(.list(type: .and).locale(.appLanguage))
  }
}
