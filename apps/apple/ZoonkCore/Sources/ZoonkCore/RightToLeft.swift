import Foundation

extension Locale.Language {
  public var isRightToLeft: Bool { characterDirection == .rightToLeft }
}

extension AttributedString {
  /// Main's `isolateRightToLeft`: a Hebrew, Arabic, Persian, Urdu or Pashto phrase keeps its own
  /// marks on the side it reads them on, alone or quoted inside a sentence in another language.
  public var isolatingRightToLeft: AttributedString {
    let line = String(characters)
    guard RightToLeft.hasRightToLeft(line) else { return self }

    let edges = runs.filter { $0.inlinePresentationIntent != nil }.flatMap { run in
      let start = String(characters[startIndex..<run.range.lowerBound]).utf16.count
      return [start, start + String(characters[run.range]).utf16.count]
    }
    var drawn = self

    for (offset, mark) in RightToLeft.marks(in: line, edges: edges).reversed() {
      let place = line.utf16.index(line.startIndex, offsetBy: offset)
      let index = drawn.index(
        drawn.startIndex, offsetByCharacters: line.distance(from: line.startIndex, to: place))
      drawn.insert(AttributedString(mark), at: index)
    }

    return drawn
  }
}

extension String {
  public var isolatingRightToLeft: String {
    String(AttributedString(self).isolatingRightToLeft.characters)
  }
}

private enum RightToLeft {
  private static let isolate = "\u{2067}"
  private static let endIsolate = "\u{2069}"

  private static let letter = #"[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]"#
  private static let mark = #"[^\p{L}\p{Cc}\p{Pi}\p{Pf}\p{Ps}\p{Pe}"'\uFFFC]"#
  private static let inBrackets = "\\(\(mark)*\(letter)(?:\(mark)|\(letter))*\\)"
  /// Hebrew writes a quote mark inside an acronym (צה"ל).
  private static let inWordQuote = "(?<=\(letter))[\"'](?=\(letter))"

  private static let phrase = regex(
    "\(letter)(?:\(mark)*(?:\(letter)|\(inBrackets))|\(inWordQuote))*")
  private static let marksBefore = regex(#"(^|[\p{Pi}\p{Pf}\p{Ps}"'])((?!\s)\#(mark)+)$"#)
  private static let marksAfter = regex(#"^(\#(mark)+)(?<!\s)($|[\p{Pi}\p{Pf}\p{Pe}"'])"#)
  private static let line = regex(#"[^\n]+"#)
  private static let anyLetter = regex(letter)
  private static let otherLetter = regex(#"(?!\#(letter))\p{L}"#)
  private static let withoutEdgeMarks = regex("^\(letter)(?:.*\(letter))?$")

  private static func regex(_ pattern: String) -> NSRegularExpression {
    try! NSRegularExpression(pattern: pattern)
  }

  static func hasRightToLeft(_ text: String) -> Bool { matches(anyLetter, text) }

  /// `edges` is where a style, such as bold or inline code, starts or ends, sorted.
  static func marks(in text: String, edges: [Int]) -> [(offset: Int, mark: String)] {
    let whole = text as NSString
    return line.matches(in: text, range: NSRange(location: 0, length: whole.length)).flatMap {
      let start = $0.range.location
      return spans(in: whole.substring(with: $0.range), edges: edges.map { $0 - start })
        .flatMap { [($0.lowerBound + start, isolate), ($0.upperBound + start, endIsolate)] }
    }
  }

  private static func spans(in line: String, edges: [Int]) -> [Range<Int>] {
    guard matches(anyLetter, line) else { return [] }
    if matches(otherLetter, line) { return phrases(in: line as NSString, edges: edges) }
    return matches(withoutEdgeMarks, line) ? [] : [0..<line.utf16.count]
  }

  /// The marks beside a phrase are its own only when a quote, a bracket or a style closes around
  /// them.
  private static func phrases(in line: NSString, edges: [Int]) -> [Range<Int>] {
    phrase.matches(in: line as String, range: NSRange(location: 0, length: line.length)).map {
      let (start, end) = ($0.range.location, $0.range.location + $0.range.length)
      let from = edges.last { $0 <= start }.flatMap { $0 < 0 ? nil : $0 }
      let to = edges.first { $0 >= end }.flatMap { $0 > line.length ? nil : $0 }
      let before = groups(
        marksBefore,
        line.substring(with: NSRange(location: from ?? 0, length: start - (from ?? 0))))
      let after = groups(
        marksAfter, line.substring(with: NSRange(location: end, length: (to ?? line.length) - end)))
      let opens = before.map { !$0[0].isEmpty || from != nil } ?? false
      let closes = after.map { !$0[1].isEmpty || to != nil } ?? false
      let first = start - (opens ? before![1].utf16.count : 0)
      let last = end + (closes ? after![0].utf16.count : 0)
      return first..<last
    }
  }

  private static func matches(_ regex: NSRegularExpression, _ text: String) -> Bool {
    regex.firstMatch(in: text, range: NSRange(location: 0, length: text.utf16.count)) != nil
  }

  private static func groups(_ regex: NSRegularExpression, _ text: String) -> [String]? {
    regex.firstMatch(in: text, range: NSRange(location: 0, length: text.utf16.count)).map {
      match in
      (1..<match.numberOfRanges).map { (text as NSString).substring(with: match.range(at: $0)) }
    }
  }
}
