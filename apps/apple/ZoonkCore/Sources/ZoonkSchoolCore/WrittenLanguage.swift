import Foundation

/// Whether a language is written from the right: words start on their own side, whichever the
/// screen's is, and a family's may be one the app doesn't speak.
public func isWrittenFromTheRight(_ language: String) -> Bool {
  Locale.Language(identifier: language).characterDirection == .rightToLeft
}
