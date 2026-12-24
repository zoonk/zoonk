import Foundation

/// One word with what stands around it, and its number in the text: what the school's side counts as
/// read so far.
public struct ReadWord: Hashable, Sendable {
  public let index: Int
  public let text: String

  private static let word = try! NSRegularExpression(pattern: #"\S*[\p{L}\p{N}]\S*"#)

  /// A text's paragraphs, each as its words, counted as the web's `listTextWords` counts them.
  public static func paragraphs(of text: String) -> [[ReadWord]] {
    var counted = 0

    return text.split(separator: /\n{2,}/).compactMap {
      let paragraph = String($0) as NSString
      let starts = word.matches(
        in: paragraph as String, range: NSRange(location: 0, length: paragraph.length)
      ).map(\.range.location)
      guard !starts.isEmpty else { return nil }

      return starts.indices.map { place in
        let from = place == 0 ? 0 : starts[place]
        let to = place + 1 < starts.count ? starts[place + 1] : paragraph.length
        defer { counted += 1 }
        return ReadWord(
          index: counted,
          text: paragraph.substring(with: NSRange(location: from, length: to - from)))
      }
    }
  }
}
