import Foundation
import NaturalLanguage

public enum AnswerDiff {
  public typealias Part = VerdictDiff.Part

  struct Token {
    let key: String
    let text: String
  }

  private struct Edges {
    let core: String
    let lead: String
    let trail: String
    let isPunctuation: Bool

    init(_ text: String) {
      let scalars = Array(text.unicodeScalars)
      let isEdge = { (scalar: Unicode.Scalar) in
        CharacterSet.punctuationCharacters.contains(scalar) || CharacterSet.symbols.contains(scalar)
      }
      let start = scalars.firstIndex { !isEdge($0) }

      guard let start, let last = scalars.lastIndex(where: { !isEdge($0) }) else {
        (core, lead, trail, isPunctuation) = (text, "", "", true)
        return
      }

      isPunctuation = false
      lead = Self.string(scalars[..<start])
      core = Self.string(scalars[start...last])
      trail = Self.string(scalars[(last + 1)...])
    }

    private static func string(_ scalars: ArraySlice<Unicode.Scalar>) -> String {
      var view = String.UnicodeScalarView()
      view.append(contentsOf: scalars)
      return String(view)
    }
  }

  private enum Stretch {
    case same(String)
    case changed(lead: String, wrong: String, right: String, trail: String)
  }

  private static let mostOfIt = 0.6

  public static func diff(answer: String, correct: String) -> [Part]? {
    let said = tokens(answer)
    let right = tokens(correct)

    guard !said.isEmpty, !right.isEmpty else { return nil }

    let parts = walk(said, right)
    let kept = parts.filter { $0.kind == .same }.count
    let changed = parts.contains { $0.kind != .same }

    guard changed, Double(kept) >= Double(right.count) * (1 - mostOfIt) else { return nil }

    return narrowUnspaced(spaceOut(stretches(parts)))
  }

  /// Lessons ignore case and punctuation, so a fix only of those leaves the word as it reads.
  private static func words(_ answer: String, to correct: String) -> [Part] {
    narrowUnspaced(spaceOut(stretches(walk(tokens(answer), tokens(correct)))))
  }

  /// A checker may correct a whole phrase, so only the words it changes beyond case and punctuation
  /// are struck.
  public static func place(
    corrections: [LessonStepResult.Correction], in answer: String
  ) -> [Part]? {
    var placed: [Part] = []
    var rest = answer[...]

    for correction in corrections {
      guard !correction.wrong.isEmpty, let range = place(of: correction.wrong, in: rest)
      else {
        return nil
      }

      let before = String(correction.wrong.prefix { $0.isWhitespace })
      let after = String(correction.wrong.reversed().prefix { $0.isWhitespace }.reversed())
      let written = correction.wrong.trimmingCharacters(in: .whitespacesAndNewlines)
      let wrong = Edges(written)
      let right = Edges(correction.right.trimmingCharacters(in: .whitespacesAndNewlines))
      let lead = isKept(wrong.lead, right.lead) ? wrong.lead : ""
      let trail = isKept(wrong.trail, right.trail) ? wrong.trail : ""

      placed.append(Part(kind: .same, text: String(rest[..<range.lowerBound]) + before + lead))
      placed += words(
        String(written.dropFirst(lead.count).dropLast(trail.count)),
        to: (lead.isEmpty ? right.lead : "") + right.core + (trail.isEmpty ? right.trail : ""))
      placed.append(Part(kind: .same, text: trail + after))
      rest = rest[range.upperBound...]
    }

    placed.append(Part(kind: .same, text: String(rest)))

    return joined(placed)
  }

  /// The first place `wrong` stands on its own, not as the start of a contraction ("you" in
  /// "you're"), or the first at all when it's only ever part of a word.
  private static func place(of wrong: String, in rest: Substring) -> Range<String.Index>? {
    let first = rest.range(of: wrong)
    var found = first

    while let range = found {
      if !isInsideWord(rest, range.lowerBound), !isInsideWord(rest, range.upperBound),
        rest[range.upperBound...].prefixMatch(of: /['’]\p{L}/) == nil
      {
        return range
      }

      found = rest.range(of: wrong, range: rest.index(after: range.lowerBound)..<rest.endIndex)
    }

    return first
  }

  /// Whether the text runs on across `index`, inside a word of a script that puts spaces between
  /// words. `rest` may start mid-sentence, so what's before it counts too.
  private static func isInsideWord(_ rest: Substring, _ index: String.Index) -> Bool {
    let text = rest.base

    guard index > text.startIndex, index < text.endIndex else {
      return false
    }

    return [text[text.index(before: index)], text[index]].allSatisfy {
      ($0.isLetter || $0.isNumber) && !isUnspaced(String($0))
    }
  }

  private static func joined(_ parts: [Part]) -> [Part] {
    parts.filter { !$0.text.isEmpty }.reduce(into: []) { merged, part in
      if part.kind == .same, let last = merged.last, last.kind == .same {
        merged[merged.count - 1] = Part(kind: .same, text: last.text + part.text)
      } else {
        merged.append(part)
      }
    }
  }

  /// Main's `diffCorrection`: a language correction keeps case and punctuation, which are often the
  /// whole correction.
  public static func correct(_ quote: String, to correction: String) -> [Part] {
    let parts = walk(words(quote), words(correction))
    var diff: [Part] = []
    var index = 0

    while index < parts.count {
      let isSame = parts[index].kind == .same
      let run = parts[index...].prefix { ($0.kind == .same) == isSame }
      let text = { (kind: Part.Kind) in
        run.filter { $0.kind == kind }.map(\.text).joined(separator: " ")
      }

      if index > 0 { diff.append(Part(kind: .same, text: " ")) }
      diff += isSame ? [Part(kind: .same, text: text(.same))] : change(text(.wrong), text(.right))
      index += run.count
    }

    return narrowUnspaced(joined(diff))
  }

  /// A script written without spaces keeps a whole sentence in one word, so a change there narrows
  /// to the characters that differ: 私は犬が好きです → 猫 strikes only 犬.
  static func narrowUnspaced(_ parts: [Part]) -> [Part] {
    var narrowed: [Part] = []
    var index = 0

    while index < parts.count {
      let part = parts[index]

      if part.kind == .wrong, index + 1 < parts.count, parts[index + 1].kind == .right,
        isUnspaced(part.text), isUnspaced(parts[index + 1].text)
      {
        let from = Array(part.text)
        let to = Array(parts[index + 1].text)
        let lead = zip(from, to).prefix { $0 == $1 }.count
        let trail = zip(from[lead...].reversed(), to[lead...].reversed()).prefix { $0 == $1 }.count

        narrowed += [
          Part(kind: .same, text: String(from[..<lead])),
          Part(kind: .wrong, text: String(from[lead..<(from.count - trail)])),
          Part(kind: .right, text: String(to[lead..<(to.count - trail)])),
          Part(kind: .same, text: String(from[(from.count - trail)...])),
        ]
        index += 2
      } else {
        narrowed.append(part)
        index += 1
      }
    }

    return joined(narrowed)
  }

  private static func isUnspaced(_ text: String) -> Bool {
    let unspaced =
      #/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/#

    return text.contains(unspaced) && !text.contains { $0.isWhitespace }
  }

  private static func words(_ text: String) -> [Token] {
    text.split(whereSeparator: \.isWhitespace).map { Token(key: String($0), text: String($0)) }
  }

  private static func change(_ wrong: String, _ right: String) -> [Part] {
    let from = Array(wrong)
    let to = Array(right)
    let lead = sharedPunctuation(from, to)
    let trail = sharedPunctuation(from[lead...].reversed(), to[lead...].reversed())

    return [
      Part(kind: .same, text: String(from[..<lead])),
      Part(kind: .wrong, text: String(from[lead..<(from.count - trail)])),
      Part(kind: .right, text: String(to[lead..<(to.count - trail)])),
      Part(kind: .same, text: String(from[(from.count - trail)...])),
    ]
  }

  private static func sharedPunctuation(_ first: [Character], _ second: [Character]) -> Int {
    let longest = max(0, min(first.count, second.count) - 1)

    return zip(first, second).prefix(longest)
      .prefix { $0 == $1 && ($0.isPunctuation || $0.isSymbol) }.count
  }

  private static func isKept(_ wrong: String, _ right: String) -> Bool {
    right == wrong || right.isEmpty
  }

  private static func tokens(_ text: String) -> [Token] {
    text.split(whereSeparator: \.isWhitespace).map { word in
      let edges = Edges(String(word))
      return Token(key: edges.isPunctuation ? "" : edges.core.lowercased(), text: String(word))
    }
  }

  /// A missing word has no tile. The words already placed use the verdict's same alignment.
  static func marks(_ words: [String], expected: [String], key: (String) -> String) -> [Bool] {
    func tile(_ word: String) -> Token {
      Token(key: key(word), text: word)
    }

    return walk(words.map(tile), expected.map(tile)).compactMap { part in
      part.kind == .right ? nil : part.kind == .same
    }
  }

  static func walk(_ said: [Token], _ right: [Token]) -> [Part] {
    var lengths = Array(
      repeating: Array(repeating: 0, count: right.count + 1), count: said.count + 1)

    for row in stride(from: said.count - 1, through: 0, by: -1) {
      for column in stride(from: right.count - 1, through: 0, by: -1) {
        lengths[row][column] =
          said[row].key == right[column].key
          ? lengths[row + 1][column + 1] + 1
          : max(lengths[row + 1][column], lengths[row][column + 1])
      }
    }

    var parts: [Part] = []
    var row = 0
    var column = 0

    while row < said.count || column < right.count {
      if row < said.count, column < right.count, said[row].key == right[column].key {
        parts.append(Part(kind: .same, text: right[column].text))
        row += 1
        column += 1
      } else if row < said.count,
        column >= right.count || lengths[row + 1][column] >= lengths[row][column + 1]
      {
        parts.append(Part(kind: .wrong, text: said[row].text))
        row += 1
      } else {
        parts.append(Part(kind: .right, text: right[column].text))
        column += 1
      }
    }

    return parts
  }

  private static func stretches(_ parts: [Part]) -> [Stretch] {
    var runs: [[Part]] = []

    for part in parts {
      if let first = runs.last?.first, (first.kind == .same) == (part.kind == .same) {
        runs[runs.count - 1].append(part)
      } else {
        runs.append([part])
      }
    }

    return runs.map { run in
      let words = { (kind: Part.Kind) in
        run.filter { $0.kind == kind }.map(\.text).joined(separator: " ")
      }

      if run.first?.kind == .same {
        return .same(words(.same))
      }

      let right = split(words(.right))
      return .changed(
        lead: right.lead, wrong: split(words(.wrong)).core, right: right.core, trail: right.trail)
    }
  }

  /// The punctuation at a run's ends belongs to its first and last words, so a mark that stands
  /// alone, as French writes " !", stays in the run.
  private static func split(_ run: String) -> (lead: String, core: String, trail: String) {
    let words = run.split(whereSeparator: \.isWhitespace).map(String.init)
    let lead = words.first.map { Edges($0).lead } ?? ""
    let trail = words.last.map { Edges($0).trail } ?? ""
    let core = run.unicodeScalars.dropFirst(lead.unicodeScalars.count)
      .dropLast(trail.unicodeScalars.count)
    return (lead, String(String.UnicodeScalarView(core)), trail)
  }

  private static func spaceOut(_ stretches: [Stretch]) -> [Part] {
    stretches.indices.flatMap { index -> [Part] in
      let before = index > 0 ? stretches[index - 1] : nil
      let after = index + 1 < stretches.count ? stretches[index + 1] : nil

      switch stretches[index] {
      case .changed(let lead, let wrong, let right, let trail):
        return [
          Part(kind: .same, text: before == nil ? lead : ""),
          Part(kind: .wrong, text: wrong),
          Part(kind: .right, text: right),
          Part(kind: .same, text: after == nil ? trail : ""),
        ].filter { !$0.text.isEmpty }
      case .same(let text):
        var start = ""
        var end = ""

        if case .changed(_, _, _, let trail) = before {
          start = trail + " "
        }

        if case .changed(let lead, _, _, _) = after {
          end = " " + lead
        }

        return [Part(kind: .same, text: start + text + end)]
      }
    }
  }
}

public enum VerdictReason {
  public static let length = 160

  public static func of(_ feedback: String?, language: String?) -> (reason: String?, more: Bool) {
    let text = feedback?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""

    guard !text.isEmpty else { return (nil, false) }

    let paragraph =
      text.components(separatedBy: "\n").split { $0.trimmingCharacters(in: .whitespaces).isEmpty }
      .first.map { $0.joined(separator: "\n") } ?? text
    let isPlain = !startsBlock(paragraph) && !paragraph.contains("\n")

    guard isPlain else { return (nil, true) }

    if paragraph == text, text.count <= length {
      return (text, false)
    }

    let sentence = firstSentence(paragraph, language: language)
    return sentence.count <= length && isBalanced(sentence) ? (sentence, true) : (nil, true)
  }

  private static func startsBlock(_ text: String) -> Bool {
    text.range(of: #"^(?:[-*+] |\d+[.)] |#{1,6} |\||```|>|\$\$)"#, options: .regularExpression)
      != nil
  }

  private static func isBalanced(_ text: String) -> Bool {
    ["$", "`", "**"].allSatisfy { text.components(separatedBy: $0).count % 2 == 1 }
  }

  public static func firstSentence(_ text: String, language: String?) -> String {
    let tokenizer = NLTokenizer(unit: .sentence)
    tokenizer.string = text

    if let language {
      tokenizer.setLanguage(NLLanguage(rawValue: language))
    }

    let range = tokenizer.tokenRange(at: text.startIndex)
    return String(text[range]).trimmingCharacters(in: .whitespacesAndNewlines)
  }
}
