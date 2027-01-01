import Foundation

/// Main's `code-fence`: a CommonMark fenced code block, written with backticks or tildes and closed
/// by a line of the same character at least as long. A backtick fence's info string can't hold a
/// backtick, so "```x```" stays inline code.
public struct CodeFence: Equatable, Sendable {
  public let block: FencedCode
  public let isClosed: Bool
  public let start: Int
  /// The line after the closing fence; a fence that never closes runs to the text's end.
  public let end: Int

  public static func read(_ lines: [String], at index: Int) -> CodeFence? {
    guard lines.indices.contains(index), let opening = lines[index].wholeMatch(of: openingFence)
    else {
      return nil
    }

    let fence = opening.output.fence
    let indent = opening.output.indent.count
    // A fence is one character repeated, so a closing one as long or longer starts with the opening one.
    let close = lines.indices.first { line in
      line > index
        && lines[line].wholeMatch(of: closingFence)?.output.fence.hasPrefix(fence) == true
    }

    return CodeFence(
      block: FencedCode(
        lines[(index + 1)..<(close ?? lines.count)]
          .map { line in String(line.dropFirst(min(indent, line.prefix { $0 == " " }.count))) }
          .joined(separator: "\n"),
        info: opening.output.info),
      isClosed: close != nil, start: index, end: close.map { $0 + 1 } ?? lines.count)
  }

  public static func whole(_ text: String) -> CodeFence? {
    let lines = RichTextBlock.lines(text.trimmingCharacters(in: .whitespacesAndNewlines))

    return read(lines, at: 0).flatMap { $0.isClosed && $0.end == lines.count ? $0 : nil }
  }

  public static func all(in lines: [String]) -> [CodeFence] {
    var fences: [CodeFence] = []
    var index = 0

    while index < lines.count {
      if let fence = read(lines, at: index) {
        fences.append(fence)
        index = fence.end
      } else {
        index += 1
      }
    }

    return fences
  }

  /// Every line a fence covers, its fences included: code, where nothing is parsed.
  public static func lines(in lines: [String]) -> IndexSet {
    all(in: lines).reduce(into: IndexSet()) { $0.insert(integersIn: $1.start..<$1.end) }
  }

  /// Main's `parseRichLine`, for text drawn on one line such as an answer quoted in a sentence:
  /// `prose` reads its words, and each code block reads as one run of inline code, its lines
  /// trimmed and joined, a space apart from the words around it.
  public static func line(_ text: String, prose: (String) -> RichInline) -> RichInline {
    let lines = RichTextBlock.lines(text)
    let fences = all(in: lines)

    guard !fences.isEmpty else {
      return prose(text)
    }

    var pieces: [RichInline] = []
    var from = 0

    for fence in fences {
      pieces.append(prose(lines[from..<fence.start].joined(separator: "\n")))
      pieces.append(RichInline(text: fence.inlineCode))
      from = fence.end
    }

    pieces.append(prose(lines[from...].joined(separator: "\n")))

    return pieces.filter { !$0.said.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
      .enumerated()
      .reduce(RichInline(text: AttributedString())) { line, piece in
        piece.offset == 0 ? piece.element : line + RichInline(text: " ") + piece.element
      }
  }

  public var inlineCode: AttributedString {
    var run = AttributedString(CodeBreaks.insertedInLongWords(into: Self.oneLine(block.code)))
    run.inlinePresentationIntent = .code
    return run
  }

  /// Code's lines on one line, each without its indentation, as main's one-line code reads it.
  public static func oneLine(_ code: String) -> String {
    code.split(separator: "\n", omittingEmptySubsequences: false)
      .map { $0.trimmingCharacters(in: .whitespaces) }
      .filter { !$0.isEmpty }
      .joined(separator: " ")
  }

  // Regex isn't Sendable, but these are built once and never mutated: matching only reads them.
  nonisolated(unsafe) private static let openingFence =
    /(?<indent>[ ]{0,3})(?<fence>`{3,}(?=[^`]*$)|~{3,})(?<info>.*)/
  nonisolated(unsafe) private static let closingFence = /[ ]{0,3}(?<fence>`{3,}|~{3,})[ ]*/
}

/// What a fence holds, and what docs write after its marks: the language, then the file it's in
/// (`title="src/app.ts"` or `filename="src/app.ts"`) and the lines that matter (`{4,7-9}`).
public struct FencedCode: Hashable, Sendable {
  /// The lines between the fences as written, less the opening fence's own indentation.
  public let code: String
  public let language: String?
  public let title: String?
  /// From 1.
  public let marked: [ClosedRange<Int>]

  public init(
    code: String, language: String?, title: String? = nil, marked: [ClosedRange<Int>] = []
  ) {
    self.code = code
    self.language = language
    self.title = title
    self.marked = marked
  }

  fileprivate init(_ code: String, info: some StringProtocol) {
    let written = info.trimmingCharacters(in: .whitespacesAndNewlines)
    let title = written.firstMatch(of: Self.titlePattern).flatMap { $0.output.1 ?? $0.output.2 }?
      .trimmingCharacters(in: .whitespaces)
    let lines = written.firstMatch(of: Self.markedPattern)?.output.1.split(separator: ",") ?? []

    self.init(
      code: code,
      language: written.prefixMatch(of: Self.languagePattern)?.output.lowercased(),
      title: title?.isEmpty == false ? title : nil,
      marked: lines.compactMap { range in
        guard
          let read = range.trimmingCharacters(in: .whitespaces)
            .wholeMatch(of: Self.rangePattern)?.output,
          let from = Int(read.1), let to = Int(read.2 ?? read.1), from <= to
        else { return nil }
        return from...to
      })
  }

  /// What a program prints. Under a name it's a file someone keeps, such as a `robots.txt`.
  public var isOutput: Bool {
    title == nil && language.map { ["text", "plaintext", "txt"].contains($0) } ?? false
  }

  /// Words someone takes somewhere else, such as a prompt: neither code nor a file.
  public var isToPaste: Bool { language == nil && title == nil }

  public func isMarked(line: Int) -> Bool { marked.contains { $0.contains(line) } }

  /// Each run of marked lines as written, by the line it starts at. With everything marked, that's
  /// the file.
  public var markedCode: [Int: String] {
    let lines = code.split(separator: "\n", omittingEmptySubsequences: false)
    guard !marked.contains(where: { $0 == 1...lines.count }) else { return [:] }

    return Dictionary(
      marked.filter { lines.indices.contains($0.lowerBound - 1) }.map { range in
        (
          range.lowerBound,
          lines[(range.lowerBound - 1)..<min(range.upperBound, lines.count)]
            .joined(separator: "\n")
        )
      }, uniquingKeysWith: { first, _ in first })
  }

  /// Lines left out of a file: half of one would run as if it were all of it.
  public var hasGap: Bool { code.contains(Self.gapPattern) }

  /// A part of a file, whose lines have other numbers there.
  public var isPart: Bool { hasGap || (title != nil && code.first?.isWhitespace == true) }

  // Regex isn't Sendable, but these are built once and never mutated: matching only reads them.
  nonisolated(unsafe) private static let languagePattern = /[^\s{=]+(?=[\s{]|$)/
  nonisolated(unsafe) private static let titlePattern =
    /\b(?:filename|title)=(?:"([^"]*)"|'([^']*)')/
  nonisolated(unsafe) private static let markedPattern = /\{([\d\s,\-]+)\}/
  nonisolated(unsafe) private static let rangePattern = /(\d{1,5})(?:-(\d{1,5}))?/
  nonisolated(unsafe) private static let gapPattern =
    /^[ \t]*(?:⋯|…|\.{3})[ \t]*$/.anchorsMatchLineEndings()
}

/// Main's `code-breaks`: where a wrapped line of code reads best when it splits, before a `.` and
/// after an opening bracket or a comma, never inside an empty pair (`()`) or `...`. Text breaks at a zero
/// width space, which draws nothing and isn't spoken.
public enum CodeBreaks {
  public static let mark: Character = "\u{200B}"

  public static func inserted(into text: String) -> String {
    var result = ""
    var previous: Character?

    for character in text {
      if let previous, breaks(between: previous, and: character) {
        result.append(mark)
      }

      result.append(character)
      previous = character
    }

    return result
  }

  /// The system breaks a line between the two characters that open a value in a text, `${`.
  public static func glued(_ text: String) -> String {
    text.replacing("${", with: "$\u{2060}{")
  }

  /// Main's `withWordBreakPoints`, for inline code in a sentence: a word this short fits on a line
  /// of the narrowest column, larger text included, so it moves to the next line whole; only a
  /// longer one splits at its break points.
  public static func insertedInLongWords(into text: String) -> String {
    var result = ""
    var word = ""

    func flush() {
      result += word.count > wholeWordLength ? inserted(into: word) : word
      word = ""
    }

    for character in text {
      if character.isWhitespace {
        flush()
        result.append(character)
      } else {
        word.append(character)
      }
    }

    flush()
    return result
  }

  private static let wholeWordLength = 20

  public static func breaks(between before: Character, and after: Character) -> Bool {
    (after == "." && before != ".") || ("([{,".contains(before) && !")]}".contains(after))
  }
}
