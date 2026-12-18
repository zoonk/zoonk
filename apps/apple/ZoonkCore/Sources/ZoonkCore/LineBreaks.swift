import Foundation

public enum LineBreaks {
  static let wordJoiner = "\u{2060}"

  /// The pieces of a text a line can break between: after a space or a hyphen, and between the
  /// characters of a script written without spaces.
  public static func pieces(of text: String) -> [String] {
    let string = text as CFString
    let tokenizer = CFStringTokenizerCreate(
      nil, string, CFRange(location: 0, length: CFStringGetLength(string)),
      kCFStringTokenizerUnitLineBreak, nil)
    var pieces: [String] = []

    while CFStringTokenizerAdvanceToNextToken(tokenizer) != [] {
      let range = CFStringTokenizerGetCurrentTokenRange(tokenizer)
      pieces.append(
        (text as NSString).substring(
          with: NSRange(location: range.location, length: range.length)))
    }

    return pieces
  }

  /// The same text without a place for a line to break, unless it's wider than the line.
  static func held(_ text: String) -> String {
    let pieces = pieces(of: text)

    return pieces.enumerated().map { index, piece in
      index == pieces.count - 1 || piece.last?.isWhitespace == true ? piece : piece + wordJoiner
    }
    .joined().replacing(" ", with: "\u{00A0}")
  }
}
