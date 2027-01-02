import Foundation

extension Locale.Language {
  /// By script, since Foundation knows the direction of Arabic but not of Egyptian Arabic.
  public var isRightToLeft: Bool {
    let script = Locale.Language(identifier: maximalIdentifier).script?.identifier
    return script.map(RightToLeft.scripts.contains) ?? false
  }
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
  /// Whether a line of an unknown language is all in a right-to-left one, names in other scripts
  /// aside.
  public var isRightToLeft: Bool { RightToLeft.isRightToLeft(self) }

  public var isolatingRightToLeft: String {
    String(AttributedString(self).isolatingRightToLeft.characters)
  }
}

private enum RightToLeft {
  static let scripts: Set<String> = [
    "Adlm", "Arab", "Aran", "Armi", "Hebr", "Nkoo", "Syrc", "Thaa",
  ]
  private static let isolate = "\u{2067}"
  private static let endIsolate = "\u{2069}"

  private static let rtl = #"[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]"#
  private static let mark = #"[^\p{L}\p{Cc}\p{Pi}\p{Pf}\p{Ps}\p{Pe}"'\uFFFC]"#
  /// `rtl` also holds vowel signs and digits, which `mark` matches too: a letter alone keeps the two
  /// apart.
  private static let letter = #"(?=\p{L})"# + rtl
  private static let inBrackets = "\\((?=[^()]*\(letter))(?:\(mark)|\(letter))*\\)"
  /// Hebrew writes a quote mark inside an acronym (צה"ל).
  private static let inWordQuote = "(?<=\(rtl))[\"'](?=\(rtl))"

  private static let phrase = regex(
    "\(letter)(?:\(mark)*(?:\(letter)|\(inBrackets))|\(inWordQuote))*\(rtl)*")
  /// French sets a quote's own text off with a space.
  private static let marksBefore = regex(
    #"(^|[\p{Pi}\p{Pf}\p{Ps}"']|«\s+)((?!\s)\#(mark)+)$"#)
  /// A reading or a meaning right after a phrase closes it too.
  private static let marksAfter = regex(
    #"^(\#(mark)+)(?<!\s)($|[\p{Pi}\p{Pf}\p{Pe}"':]|\s+[»(]|\s*[–—=→])"#)
  private static let line = regex(#"[^\n]+"#)
  private static let anyLetter = regex(rtl)
  private static let otherLetter = regex(#"(?!\#(rtl))\p{L}"#)
  private static let startsRightToLeft = regex(#"^\P{L}*"# + letter)
  /// A word of another script that isn't a name or an acronym, such as Wi-Fi or iPhone.
  private static let otherWord = regex(
    #"(?<![\p{L}\p{M}])(?:(?!\#(rtl))[^\P{L}\p{Lu}]|\p{M})+(?!\p{L})"#)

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
    return isRightToLeft(line)
      ? [0..<line.utf16.count] : phrases(in: line as NSString, edges: edges)
  }

  static func isRightToLeft(_ line: String) -> Bool {
    matches(anyLetter, line)
      && (!matches(otherLetter, line)
        || (matches(startsRightToLeft, line) && !matches(otherWord, line)))
  }

  /// The marks beside a phrase are its own only when a quote, a bracket or a style closes around
  /// them.
  private static func phrases(in line: NSString, edges: [Int]) -> [Range<Int>] {
    let whole = NSRange(location: 0, length: line.length)
    let phrases = phrase.matches(in: line as String, range: whole).map(\.range)

    return phrases.enumerated().map { index, phrase in
      let (start, end) = (phrase.location, phrase.upperBound)
      let from = max(
        edges.last { $0 <= start } ?? 0, index > 0 ? phrases[index - 1].upperBound : 0)
      let to = min(
        edges.first { $0 >= end } ?? line.length,
        index + 1 < phrases.count ? phrases[index + 1].location : line.length)
      let before = groups(
        marksBefore, line.substring(with: NSRange(location: from, length: start - from)))
      let after = groups(marksAfter, line.substring(with: NSRange(location: end, length: to - end)))
      var opening = 0
      var closing = 0

      if let before, !before[0].isEmpty || edges.contains(from) {
        opening = before[1].utf16.count
      }
      if let after, !after[1].isEmpty || edges.contains(to) {
        closing = after[0].utf16.count
      }

      return (start - opening)..<(end + closing)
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
