import Foundation

/// Notes a long paste, once for each save, as the web's `usePasted` does. Moving their own words
/// around isn't one: what was in the text, or was cut out of it since the page opened, is theirs.
public struct PasteWatch {
  /// Enough to hold what they cut and put back, and no more.
  private static let mostKept = 20
  /// A word or a line is how anyone types. This is a piece somebody would want to know about.
  public static let longPaste = 120

  /// How many long pastes there were, and how many of them the school was told of.
  public private(set) var pastes = 0
  private var told = 0
  public var hasPasted: Bool { pastes > told }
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
    if !(theirs + [Self.bare(text)]).contains(where: { $0.contains(pasted) }) { pastes += 1 }
  }

  /// Once a save that said so got through. `pastes` is what there was as it left, so one made
  /// meanwhile is still said next time.
  public mutating func tell(of pastes: Int) {
    told = max(told, pastes)
  }

  private static func bare(_ text: String) -> String {
    text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
  }
}
