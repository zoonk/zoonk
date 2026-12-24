import Foundation

/// Notes a long paste, once for each save, as the web's `usePasted` does. Moving their own words
/// around isn't one: what was in the text, or was cut out of it since the page opened, is theirs.
public struct PasteWatch {
  /// Enough to hold what they cut and put back, and no more.
  private static let mostKept = 20
  /// A word or a line is how anyone types. This is a piece somebody would want to know about.
  public static let longPaste = 120

  public private(set) var hasPasted = false
  private var theirs: [String] = []

  public init() {}

  /// What the text is now. What they had before a cut is still theirs when it comes back.
  public mutating func note(_ text: String) {
    let own = Self.bare(text)
    guard own.count >= Self.longPaste, own != theirs.last else { return }
    theirs = (theirs + [own]).suffix(Self.mostKept)
  }

  /// `words` came from the clipboard into `text`.
  public mutating func paste(_ words: String, into text: String) {
    let pasted = Self.bare(words)
    guard pasted.count >= Self.longPaste else { return }
    if !(theirs + [Self.bare(text)]).contains(where: { $0.contains(pasted) }) { hasPasted = true }
  }

  /// Once it's saved, so a save that didn't get through still says it next time.
  public mutating func forget() {
    hasPasted = false
  }

  private static func bare(_ text: String) -> String {
    text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
  }
}
