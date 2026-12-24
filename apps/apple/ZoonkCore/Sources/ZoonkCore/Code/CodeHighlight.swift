import Foundation

extension String {
  /// Byte for byte: `==` takes "é" written as one character and as "e" with an accent for the
  /// same text, though a program reads and prints them differently.
  public func isSameProgram(as other: String) -> Bool {
    utf8.elementsEqual(other.utf8)
  }
}

public enum CodeHighlight {
  public enum Kind: Equatable, Sendable {
    case builtin, comment, keyword, number, plain, string
  }

  /// The part of a line a practice has the learner fill.
  public enum Gap: Equatable, Sendable {
    case filled, open, wrong
  }

  public struct Token: Equatable, Sendable {
    public let kind: Kind
    public var text: String
    public var gap: Gap?

    public init(kind: Kind, text: String) {
      self.kind = kind
      self.text = text
    }
  }

  /// The program's lines, each as its colored runs, with every character kept as written; a comment
  /// or string that spans lines colors its part on each. `language` is a fence's name for it, such
  /// as `py`, or nil when it has none. A name the catalog doesn't know colors only what reads the
  /// same in most languages.
  @MainActor
  public static func lines(
    of code: String, language: String?, languages: CodeLanguages
  ) -> [[Token]] {
    lines(of: code, scanner: languages.scanner(named: language))
  }

  public static func lines(of code: String, scanner: CodeScanner) -> [[Token]] {
    let key = CacheKey(scanner: scanner, code: code)

    if let cached = cache.object(forKey: key) {
      return cached.lines
    }

    let units = Array(code.utf16)
    let lines = split(scanner.tokens(in: units), of: units)
    cache.setObject(Lines(lines), forKey: key)
    return lines
  }

  private static func split(_ tokens: [CodeScanner.Run], of units: [UInt16]) -> [[Token]] {
    var lines: [[Token]] = [[]]

    for token in tokens {
      var start = token.start

      for index in token.start..<token.end where units[index] == CodeScanner.newline {
        if index > start {
          lines[lines.count - 1].append(Token(kind: token.kind, text: text(units, start, index)))
        }

        lines.append([])
        start = index + 1
      }

      if token.end > start {
        lines[lines.count - 1].append(Token(kind: token.kind, text: text(units, start, token.end)))
      }
    }

    return lines
  }

  private static func text(_ units: [UInt16], _ start: Int, _ end: Int) -> String {
    String(decoding: units[start..<end], as: UTF16.self)
  }

  nonisolated(unsafe) private static let cache = NSCache<CacheKey, Lines>()

  private final class CacheKey: NSObject {
    let scanner: UUID
    let code: String

    init(scanner: CodeScanner, code: String) {
      self.scanner = scanner.id
      self.code = code
    }

    override var hash: Int {
      var hasher = Hasher()
      hasher.combine(scanner)
      var source = code
      source.withUTF8 { hasher.combine(bytes: UnsafeRawBufferPointer($0)) }
      return hasher.finalize()
    }

    override func isEqual(_ object: Any?) -> Bool {
      guard let other = object as? CacheKey else {
        return false
      }

      return scanner == other.scanner && code.isSameProgram(as: other.code)
    }
  }

  private final class Lines {
    let lines: [[Token]]

    init(_ lines: [[Token]]) {
      self.lines = lines
    }
  }
}

/// Main's `syntax-scanner`: one language's coloring, compiled from its syntax profile. It reads the
/// program as UTF-16, as JavaScript does, so its tokens end where main's do
/// (`packages/learn/src/code/fixtures/syntax-golden.json`).
public final class CodeScanner: Sendable {
  struct Run: Equatable {
    let kind: CodeHighlight.Kind
    let start: Int
    var end: Int
  }

  private enum Color: Sendable {
    case kind(CodeHighlight.Kind)
    case word
  }

  private enum Match: Sendable {
    case comment(CommentSyntax)
    case string([StringOpening], markup: Bool, singleQuotedChar: Bool, attachedMarks: Bool)
    case cDirective, phpTag, markupTag, cssAtRule
    case number, cssNumber
    case word, cssWord, hyphenatedWord
    case fallbackComment, fallbackString
  }

  private struct Rule: Sendable {
    let color: Color
    let match: Match
  }

  fileprivate struct CommentSyntax: Sendable {
    let blocks: [(open: [UInt16], close: [UInt16])]
    let lines: [[UInt16]]
    /// PHP's `#[` starts an attribute.
    let php: Bool
    /// A `#` right after a value is part of it (`$#`, `${#name}`, `$#items`).
    let attachedMarks: Bool
  }

  fileprivate struct StringOpening: Sendable {
    let form: CodeLanguageCatalog.SyntaxProfile.StringForm
    let text: [UInt16]
    let isPrefixed: Bool
  }

  /// The scanner behaviors this build knows. A profile that requires any other colors plain.
  static let knownRequirements: Set<String> = [
    "attachedMarks", "cDirective", "css", "hyphenatedWords", "markup", "php", "plain",
    "singleQuotedChar",
  ]

  static let newline = ascii("\n")

  let id = UUID()
  private let keywords: Set<String>
  private let builtins: Set<String>
  private let ignoresCase: Bool
  private let rules: [Rule]

  private init(keywords: Set<String>, builtins: Set<String>, ignoresCase: Bool, rules: [Rule]) {
    self.keywords = keywords
    self.builtins = builtins
    self.ignoresCase = ignoresCase
    self.rules = rules
  }

  static let plain = CodeScanner(keywords: [], builtins: [], ignoresCase: false, rules: [])

  /// A language we don't know, or a fence with none: only what reads the same in most languages. A
  /// comment needs its marker at a word's start and a space after `#` or `--` (`#include`, `x--`
  /// and a URL's `//` stay plain), and a quote right after a letter is an apostrophe, not a string.
  static let fallback = CodeScanner(
    keywords: [], builtins: [], ignoresCase: false,
    rules: [
      Rule(color: .kind(.comment), match: .fallbackComment),
      Rule(color: .kind(.string), match: .fallbackString),
      Rule(color: .kind(.number), match: .number),
      Rule(color: .word, match: .word),
    ])

  static func compile(_ profile: CodeLanguageCatalog.SyntaxProfile) -> CodeScanner {
    let required = Set(profile.requires)

    guard !required.contains("plain"), required.isSubset(of: knownRequirements) else {
      return plain
    }

    let css = required.contains("css")
    let markup = required.contains("markup")
    let openings = profile.strings.flatMap { form in
      [StringOpening(form: form, text: Array(form.open.utf16), isPrefixed: false)]
        + (form.prefixes ?? []).map { prefix in
          StringOpening(
            form: form, text: Array((prefix.lowercased() + form.open).utf16), isPrefixed: true)
        }
    }
    // Longest first, keeping the profile's order among equals, as main's stable sort does.
    let sortedOpenings = openings.enumerated()
      .sorted { ($0.element.text.count, -$0.offset) > ($1.element.text.count, -$1.offset) }
      .map(\.element)

    let comments = CommentSyntax(
      blocks: profile.blockComments.enumerated()
        .sorted {
          ($0.element.open.utf16.count, -$0.offset) > ($1.element.open.utf16.count, -$1.offset)
        }
        .map { (Array($0.element.open.utf16), Array($0.element.close.utf16)) },
      lines: profile.lineComments.map { Array($0.utf16) }, php: required.contains("php"),
      attachedMarks: required.contains("attachedMarks"))
    var rules = [Rule(color: .kind(.comment), match: .comment(comments))]

    if required.contains("cDirective") {
      rules.append(Rule(color: .kind(.keyword), match: .cDirective))
    }

    if required.contains("php") {
      rules.append(Rule(color: .kind(.keyword), match: .phpTag))
    }

    if markup {
      rules.append(Rule(color: .kind(.keyword), match: .markupTag))
    }

    rules.append(
      Rule(
        color: .kind(.string),
        match: .string(
          sortedOpenings, markup: markup,
          singleQuotedChar: required.contains("singleQuotedChar"),
          attachedMarks: required.contains("attachedMarks"))))

    if css {
      rules.append(Rule(color: .kind(.keyword), match: .cssAtRule))
    }

    if !markup {
      rules.append(Rule(color: .kind(.number), match: css ? .cssNumber : .number))
    }

    rules.append(
      Rule(
        color: .word,
        match: css ? .cssWord : required.contains("hyphenatedWords") ? .hyphenatedWord : .word))

    return CodeScanner(
      keywords: Set(profile.keywords), builtins: Set(profile.builtins),
      ignoresCase: profile.ignoreCase, rules: rules)
  }

  func tokens(in code: [UInt16]) -> [Run] {
    var runs: [Run] = []
    var index = 0

    while index < code.count {
      let (kind, end) = token(in: code, at: index)

      if runs.last?.kind == kind {
        runs[runs.count - 1].end = end
      } else {
        runs.append(Run(kind: kind, start: index, end: end))
      }

      index = end
    }

    return runs
  }

  private func token(in code: [UInt16], at index: Int) -> (CodeHighlight.Kind, Int) {
    let space = Scan.whileMatching(code, from: index, Scan.isSpace)

    if space > index {
      return (.plain, space)
    }

    for rule in rules {
      if let end = Self.match(rule.match, in: code, at: index), end > index {
        switch rule.color {
        case .kind(let kind): return (kind, end)
        case .word: return (wordKind(code, from: index, to: end), end)
        }
      }
    }

    return (.plain, index + 1)
  }

  /// A name after a dot is a property (`console.log`, `user.type`), never a keyword.
  private func wordKind(_ code: [UInt16], from start: Int, to end: Int) -> CodeHighlight.Kind {
    if start > 0, code[start - 1] == ascii(".") {
      return .plain
    }

    let word = String(decoding: code[start..<end], as: UTF16.self)
    let name = ignoresCase ? word.lowercased() : word

    if keywords.contains(name) {
      return .keyword
    }

    return builtins.contains(name) ? .builtin : .plain
  }

  private static func match(_ match: Match, in code: [UInt16], at index: Int) -> Int? {
    switch match {
    case .comment(let syntax): Scan.comment(code, at: index, syntax: syntax)
    case .string(let openings, let markup, let singleQuotedChar, let attachedMarks):
      Scan.string(
        code, at: index, openings: openings, markup: markup, singleQuotedChar: singleQuotedChar,
        attachedMarks: attachedMarks)
    case .cDirective: Scan.cDirective(code, at: index)
    case .phpTag: Scan.phpTag(code, at: index)
    case .markupTag: Scan.markupTag(code, at: index)
    case .cssAtRule: Scan.cssAtRule(code, at: index)
    case .number: Scan.number(code, at: index)
    case .cssNumber: Scan.cssNumber(code, at: index)
    case .word: Scan.word(code, at: index)
    case .cssWord: Scan.cssWord(code, at: index)
    case .hyphenatedWord: Scan.hyphenatedWord(code, at: index)
    case .fallbackComment: Scan.fallbackComment(code, at: index)
    case .fallbackString: Scan.fallbackString(code, at: index)
    }
  }
}

/// Main's scanner patterns, matched by hand over UTF-16 units. Each returns where its match ends, or
/// nil. Character classes follow JavaScript's `u`-flag regular expressions: `\d` and `\w` are ASCII,
/// `\p{L}` and `\p{N}` read whole code points, and `.` stops at a line terminator.
private enum Scan {
  static let backslash = ascii("\\")
  private static let hash = Array("#".utf16)
  private static let phpOpen = Array("<?php".utf16)
  private static let phpClose = Array("?>".utf16)
  private static let slashes = Array("//".utf16)
  private static let blockOpen = Array("/*".utf16)
  private static let blockClose = Array("*/".utf16)
  private static let dashes = Array("--".utf16)

  static func comment(_ code: [UInt16], at index: Int, syntax: CodeScanner.CommentSyntax) -> Int? {
    if let block = syntax.blocks.first(where: { starts(code, with: $0.open, at: index) }) {
      return find(block.close, in: code, from: index + block.open.count).map {
        $0 + block.close.count
      } ?? code.count
    }

    guard let line = syntax.lines.first(where: { starts(code, with: $0, at: index) }) else {
      return nil
    }

    if syntax.php, line == hash, index + 1 < code.count, code[index + 1] == ascii("[") {
      return nil
    }

    if syntax.attachedMarks, line == hash, follows(code, at: index, enders: hashEnders) {
      return nil
    }

    return find([CodeScanner.newline], in: code, from: index) ?? code.count
  }

  static func string(
    _ code: [UInt16], at index: Int, openings: [CodeScanner.StringOpening], markup: Bool,
    singleQuotedChar: Bool, attachedMarks: Bool
  ) -> Int? {
    // In markup only an attribute's value is a string.
    if markup, index == 0 || code[index - 1] != ascii("=") {
      return nil
    }

    // A quote right after a value is an operator, such as a transpose (`A'`).
    if attachedMarks, code[index] == ascii("'"), follows(code, at: index, enders: quoteEnders) {
      return nil
    }

    // A quote opens a char only when it closes one character later; otherwise it's a lifetime
    // (`'a`) or a type variable.
    if singleQuotedChar, code[index] == ascii("'") {
      return singleQuoted(code, at: index)
    }

    guard
      let opening = openings.first(where: { opening in
        opening.isPrefixed
          ? lowercased(code, from: index, count: opening.text.count) == opening.text
          : starts(code, with: opening.text, at: index)
      })
    else {
      return nil
    }

    return stringEnd(code, from: index + opening.text.count, form: opening.form)
  }

  private static func stringEnd(
    _ code: [UInt16], from start: Int, form: CodeLanguageCatalog.SyntaxProfile.StringForm
  ) -> Int {
    let close = Array(form.close.utf16)
    let multiline = form.multiline ?? false

    if multiline, (form.escape ?? "").isEmpty {
      return find(close, in: code, from: start).map { $0 + close.count } ?? code.count
    }

    var index = start

    while index < code.count {
      if starts(code, with: close, at: index) {
        let next = index + close.count

        guard form.escape == "double", starts(code, with: close, at: next) else {
          return next
        }

        index = next + close.count
      } else if form.escape == "backslash", code[index] == backslash {
        guard index + 1 < code.count, !isLineTerminator(code[index + 1]) else {
          return index
        }

        index += 1 + codePointLength(code, at: index + 1)
      } else if !multiline, code[index] == CodeScanner.newline {
        return index
      } else {
        index += 1
      }
    }

    return min(index, code.count)
  }

  private static let quoteEnders: Set<UInt16> = [ascii(")"), ascii("]"), ascii(".")]
  private static let hashEnders: Set<UInt16> = [ascii(")"), ascii("]"), ascii("{"), ascii("$")]

  /// `(?<=[\p{L}\p{N}_<enders>])`: whether the mark at `index` follows a value.
  private static func follows(_ code: [UInt16], at index: Int, enders: Set<UInt16>) -> Bool {
    guard let (before, _) = scalar(code, before: index) else {
      return false
    }

    return isLetter(before) || isNumber(before) || before == "_"
      || (before.isASCII && enders.contains(UInt16(before.value)))
  }

  /// `'(?:\\.|[^'\\\n])'`
  private static func singleQuoted(_ code: [UInt16], at index: Int) -> Int? {
    var cursor = index + 1

    guard cursor < code.count else {
      return nil
    }

    if code[cursor] == backslash {
      guard cursor + 1 < code.count, !isLineTerminator(code[cursor + 1]) else {
        return nil
      }

      cursor += 1 + codePointLength(code, at: cursor + 1)
    } else if code[cursor] == ascii("'") || code[cursor] == CodeScanner.newline {
      return nil
    } else {
      cursor += codePointLength(code, at: cursor)
    }

    return cursor < code.count && code[cursor] == ascii("'") ? cursor + 1 : nil
  }

  /// `#[ \t]*[a-z]+`
  static func cDirective(_ code: [UInt16], at index: Int) -> Int? {
    guard code[index] == ascii("#") else {
      return nil
    }

    let afterSpace = whileMatching(code, from: index + 1) { $0 == 0x20 || $0 == 0x09 }
    let end = whileMatching(code, from: afterSpace) { (0x61...0x7A).contains($0) }
    return end > afterSpace ? end : nil
  }

  /// `<\?php|\?>`
  static func phpTag(_ code: [UInt16], at index: Int) -> Int? {
    if starts(code, with: phpOpen, at: index) {
      return index + phpOpen.count
    }

    return starts(code, with: phpClose, at: index) ? index + phpClose.count : nil
  }

  /// `(?<=<\/?)[A-Za-z][\w:.-]*`
  static func markupTag(_ code: [UInt16], at index: Int) -> Int? {
    let opens =
      (index >= 1 && code[index - 1] == ascii("<"))
      || (index >= 2 && code[index - 1] == ascii("/")
        && code[index - 2] == ascii("<"))

    guard opens, isASCIILetter(code[index]) else {
      return nil
    }

    return whileMatching(code, from: index + 1) {
      isASCIIWord($0) || $0 == ascii(":") || $0 == ascii(".")
        || $0 == ascii("-")
    }
  }

  /// `@[\w-]+`
  static func cssAtRule(_ code: [UInt16], at index: Int) -> Int? {
    guard code[index] == ascii("@") else {
      return nil
    }

    let end = whileMatching(code, from: index + 1) { isASCIIWord($0) || $0 == ascii("-") }
    return end > index + 1 ? end : nil
  }

  /// `0x[\da-f]+|\d+(?:\.\d+)?(?:e[+-]?\d+)?`, ignoring case.
  static func number(_ code: [UInt16], at index: Int) -> Int? {
    if code[index] == ascii("0"), index + 1 < code.count,
      code[index + 1] | 0x20 == ascii("x")
    {
      let end = whileMatching(code, from: index + 2, isHexDigit)

      if end > index + 2 {
        return end
      }
    }

    var end = whileMatching(code, from: index, isDigit)

    guard end > index else {
      return nil
    }

    if end < code.count, code[end] == ascii(".") {
      let fraction = whileMatching(code, from: end + 1, isDigit)

      if fraction > end + 1 {
        end = fraction
      }
    }

    if end < code.count, code[end] | 0x20 == ascii("e") {
      var exponent = end + 1

      if exponent < code.count,
        code[exponent] == ascii("+") || code[exponent] == ascii("-")
      {
        exponent += 1
      }

      let digits = whileMatching(code, from: exponent, isDigit)

      if digits > exponent {
        end = digits
      }
    }

    return end
  }

  /// `-?(?:\d+(?:\.\d+)?|\.\d+)(?:%|[a-z]+)?`, ignoring case.
  static func cssNumber(_ code: [UInt16], at index: Int) -> Int? {
    var start = index

    if code[start] == ascii("-") {
      start += 1
    }

    var end = whileMatching(code, from: start, isDigit)

    if end > start {
      if end < code.count, code[end] == ascii(".") {
        let fraction = whileMatching(code, from: end + 1, isDigit)

        if fraction > end + 1 {
          end = fraction
        }
      }
    } else {
      guard start < code.count, code[start] == ascii(".") else {
        return nil
      }

      end = whileMatching(code, from: start + 1, isDigit)

      guard end > start + 1 else {
        return nil
      }
    }

    if end < code.count, code[end] == ascii("%") {
      return end + 1
    }

    return whileMatching(code, from: end, isCaseFoldedASCIILetter)
  }

  /// `[$\p{L}_][\p{L}\p{N}_$]*`
  static func word(_ code: [UInt16], at index: Int) -> Int? {
    word(
      code, at: index, first: { $0 == "$" || $0 == "_" || isLetter($0) },
      rest: { $0 == "$" || $0 == "_" || isLetter($0) || isNumber($0) })
  }

  /// `[\p{L}_-][\p{L}\p{N}_-]*`
  static func cssWord(_ code: [UInt16], at index: Int) -> Int? {
    word(
      code, at: index, first: { $0 == "-" || $0 == "_" || isLetter($0) },
      rest: { $0 == "-" || $0 == "_" || isLetter($0) || isNumber($0) })
  }

  /// `[\p{L}_][\p{L}\p{N}_]*(?:-[\p{L}\p{N}_]+)*`
  static func hyphenatedWord(_ code: [UInt16], at index: Int) -> Int? {
    let part: (Unicode.Scalar) -> Bool = { $0 == "_" || isLetter($0) || isNumber($0) }

    guard var end = word(code, at: index, first: { $0 == "_" || isLetter($0) }, rest: part) else {
      return nil
    }

    while end < code.count, code[end] == ascii("-") {
      let next = scalars(code, from: end + 1, while: part)

      guard next > end + 1 else {
        break
      }

      end = next
    }

    return end
  }

  private static func word(
    _ code: [UInt16], at index: Int, first: (Unicode.Scalar) -> Bool,
    rest: (Unicode.Scalar) -> Bool
  ) -> Int? {
    guard let (scalar, length) = scalar(code, at: index), first(scalar) else {
      return nil
    }

    return scalars(code, from: index + length, while: rest)
  }

  /// `(?<!:)\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|(?<!\S)(?:#|--)(?=[ \t])[^\n]*`
  static func fallbackComment(_ code: [UInt16], at index: Int) -> Int? {
    let toLineEnd = { (from: Int) in
      find([CodeScanner.newline], in: code, from: from) ?? code.count
    }

    if starts(code, with: slashes, at: index),
      index == 0 || code[index - 1] != ascii(":")
    {
      return toLineEnd(index)
    }

    if starts(code, with: blockOpen, at: index) {
      return find(blockClose, in: code, from: index + 2).map { $0 + 2 } ?? code.count
    }

    guard index == 0 || isSpace(code[index - 1]) else {
      return nil
    }

    let marker =
      code[index] == ascii("#")
      ? 1 : starts(code, with: dashes, at: index) ? 2 : 0

    guard marker > 0, index + marker < code.count,
      code[index + marker] == 0x20 || code[index + marker] == 0x09
    else {
      return nil
    }

    return toLineEnd(index)
  }

  /// `(?<![\p{L}\p{N}])(?:"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')`: only a closed string.
  static func fallbackString(_ code: [UInt16], at index: Int) -> Int? {
    let quote = code[index]

    guard quote == ascii("\"") || quote == ascii("'") else {
      return nil
    }

    if let (before, _) = scalar(code, before: index), isLetter(before) || isNumber(before) {
      return nil
    }

    var cursor = index + 1

    while cursor < code.count {
      let unit = code[cursor]

      if unit == quote {
        return cursor + 1
      }

      if unit == CodeScanner.newline {
        return nil
      }

      if unit == backslash {
        guard cursor + 1 < code.count, !isLineTerminator(code[cursor + 1]) else {
          return nil
        }

        cursor += 1 + codePointLength(code, at: cursor + 1)
      } else {
        cursor += 1
      }
    }

    return nil
  }

  static func whileMatching(_ code: [UInt16], from start: Int, _ test: (UInt16) -> Bool) -> Int {
    var index = start

    while index < code.count, test(code[index]) {
      index += 1
    }

    return index
  }

  private static func scalars(
    _ code: [UInt16], from start: Int, while test: (Unicode.Scalar) -> Bool
  ) -> Int {
    var index = start

    while let (scalar, length) = scalar(code, at: index), test(scalar) {
      index += length
    }

    return index
  }

  /// The code point at `index`; a lone surrogate is one, as in JavaScript.
  private static func scalar(_ code: [UInt16], at index: Int) -> (Unicode.Scalar, Int)? {
    guard index < code.count else {
      return nil
    }

    let unit = code[index]

    if UTF16.isLeadSurrogate(unit), index + 1 < code.count, UTF16.isTrailSurrogate(code[index + 1])
    {
      return (UTF16.decode(UTF16.EncodedScalar([unit, code[index + 1]])), 2)
    }

    return (Unicode.Scalar(unit) ?? "\u{FFFD}", 1)
  }

  private static func scalar(_ code: [UInt16], before index: Int) -> (Unicode.Scalar, Int)? {
    guard index > 0 else {
      return nil
    }

    if index >= 2, UTF16.isTrailSurrogate(code[index - 1]), UTF16.isLeadSurrogate(code[index - 2]) {
      return scalar(code, at: index - 2)
    }

    return scalar(code, at: index - 1)
  }

  private static func codePointLength(_ code: [UInt16], at index: Int) -> Int {
    scalar(code, at: index)?.1 ?? 1
  }

  static func starts(_ code: [UInt16], with prefix: [UInt16], at index: Int) -> Bool {
    guard !prefix.isEmpty, index + prefix.count <= code.count else {
      return prefix.isEmpty
    }

    for offset in prefix.indices where code[index + offset] != prefix[offset] {
      return false
    }

    return true
  }

  static func find(_ needle: [UInt16], in code: [UInt16], from start: Int) -> Int? {
    guard !needle.isEmpty, start <= code.count - needle.count else {
      return needle.isEmpty ? min(start, code.count) : nil
    }

    for index in start...(code.count - needle.count) where starts(code, with: needle, at: index) {
      return index
    }

    return nil
  }

  private static func lowercased(_ code: [UInt16], from start: Int, count: Int) -> [UInt16] {
    let end = min(start + count, code.count)
    return Array(String(decoding: code[start..<end], as: UTF16.self).lowercased().utf16)
  }

  /// JavaScript's `\s`.
  static func isSpace(_ unit: UInt16) -> Bool {
    switch unit {
    case 0x09...0x0D, 0x20, 0xA0, 0x1680, 0x2000...0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000,
      0xFEFF:
      true
    default: false
    }
  }

  private static func isLineTerminator(_ unit: UInt16) -> Bool {
    unit == 0x0A || unit == 0x0D || unit == 0x2028 || unit == 0x2029
  }

  private static func isDigit(_ unit: UInt16) -> Bool {
    (0x30...0x39).contains(unit)
  }

  private static func isHexDigit(_ unit: UInt16) -> Bool {
    isDigit(unit) || (0x61...0x66).contains(unit | 0x20)
  }

  private static func isASCIILetter(_ unit: UInt16) -> Bool {
    (0x61...0x7A).contains(unit | 0x20)
  }

  private static func isASCIIWord(_ unit: UInt16) -> Bool {
    isASCIILetter(unit) || isDigit(unit) || unit == ascii("_")
  }

  /// `[a-z]` under the `iu` flags, which also matches the long s and the Kelvin sign.
  private static func isCaseFoldedASCIILetter(_ unit: UInt16) -> Bool {
    isASCIILetter(unit) || unit == 0x017F || unit == 0x212A
  }

  private static func isLetter(_ scalar: Unicode.Scalar) -> Bool {
    switch scalar.properties.generalCategory {
    case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter: true
    default: false
    }
  }

  private static func isNumber(_ scalar: Unicode.Scalar) -> Bool {
    switch scalar.properties.generalCategory {
    case .decimalNumber, .letterNumber, .otherNumber: true
    default: false
    }
  }
}

private func ascii(_ character: Unicode.Scalar) -> UInt16 {
  UInt16(character.value)
}
