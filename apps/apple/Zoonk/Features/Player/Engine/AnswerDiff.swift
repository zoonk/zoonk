import Foundation
import NaturalLanguage

/// Main's `answer-diff`: the right sentence with the learner's slips in it, for the verdict bar's
/// answer line. A struck or fixed word never carries its punctuation: the right sentence's stays
/// around it, unmarked.
enum AnswerDiff {
  typealias Part = VerdictDiff.Part

  private struct Token {
    let key: String
    let text: String
  }

  /// A word apart from the punctuation at its ends. A token of punctuation alone stays whole.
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

  /// Past this share of the right sentence changed, the two are different sentences, not one with
  /// a slip.
  private static let mostOfIt = 0.6

  /// Nil when the two share too little to read as one sentence corrected, or nothing differs but
  /// case and punctuation.
  static func diff(answer: String, correct: String) -> [Part]? {
    let said = tokens(answer)
    let right = tokens(correct)

    guard !said.isEmpty, !right.isEmpty else { return nil }

    let parts = walk(said, right)
    let kept = parts.filter { $0.kind == .same }.count
    let changed = parts.contains { $0.kind != .same }

    guard changed, Double(kept) >= Double(right.count) * (1 - mostOfIt) else { return nil }

    return spaceOut(stretches(parts))
  }

  /// A checker's corrections placed in the learner's own sentence, each wrong part followed by its
  /// fix. The punctuation at a wrong part's ends stays the sentence's own, outside what is struck,
  /// unless the fix changes it. Nil when a part can't be found there in order.
  static func place(
    corrections: [LessonStepResult.Correction], in answer: String
  ) -> [Part]? {
    var placed: [Part] = []
    var rest = answer[...]

    for correction in corrections {
      guard !correction.wrong.isEmpty, let range = rest.range(of: correction.wrong) else {
        return nil
      }

      let wrong = Edges(correction.wrong)
      let right = Edges(correction.right)
      let lead = isKept(wrong.lead, right.lead) ? wrong.lead : ""
      let trail = isKept(wrong.trail, right.trail) ? wrong.trail : ""

      placed.append(Part(kind: .same, text: String(rest[..<range.lowerBound]) + lead))
      placed.append(
        Part(
          kind: .wrong,
          text: String(correction.wrong.dropFirst(lead.count).dropLast(trail.count))))
      placed.append(
        Part(
          kind: .right,
          text: (lead.isEmpty ? right.lead : "") + right.core + (trail.isEmpty ? right.trail : "")))
      placed.append(Part(kind: .same, text: trail))
      rest = rest[range.upperBound...]
    }

    placed.append(Part(kind: .same, text: String(rest)))

    return placed.filter { !$0.text.isEmpty }.reduce(into: []) { merged, part in
      if part.kind == .same, let last = merged.last, last.kind == .same {
        merged[merged.count - 1] = Part(kind: .same, text: last.text + part.text)
      } else {
        merged.append(part)
      }
    }
  }

  /// One side of a correction's punctuation is the sentence's own unless the fix changes it.
  private static func isKept(_ wrong: String, _ right: String) -> Bool {
    right == wrong || right.isEmpty
  }

  private static func tokens(_ text: String) -> [Token] {
    text.split(whereSeparator: \.isWhitespace).map { word in
      let edges = Edges(String(word))
      return Token(key: edges.isPunctuation ? "" : edges.core.lowercased(), text: String(word))
    }
  }

  /// The longest run of words the two share, then a walk that keeps it.
  private static func walk(_ said: [Token], _ right: [Token]) -> [Part] {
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

  /// Words of one kind in a row become one stretch, and inside a changed stretch the learner's
  /// words come first, then what belongs there, as a correction reads. The punctuation at a changed
  /// stretch's ends is the right sentence's and stays out of what is struck and what is fixed.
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

      let right = Edges(words(.right))
      return .changed(
        lead: right.lead, wrong: Edges(words(.wrong)).core, right: right.core, trail: right.trail)
    }
  }

  /// The unchanged text carries the spaces and the punctuation around a change, so a struck word
  /// never strikes a space or a period.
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

/// Main's `getVerdictReason`: a verdict's one reason.
enum VerdictReason {
  /// The longest reason that still reads as one line of thought under a verdict.
  static let length = 160

  /// The feedback when it's one short paragraph, otherwise its first sentence when that stands on
  /// its own. `more` says the feedback holds more than the reason, which Explain shows whole.
  static func of(_ feedback: String?, language: String?) -> (reason: String?, more: Bool) {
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

  static func firstSentence(_ text: String, language: String?) -> String {
    let tokenizer = NLTokenizer(unit: .sentence)
    tokenizer.string = text

    if let language {
      tokenizer.setLanguage(NLLanguage(rawValue: language))
    }

    let range = tokenizer.tokenRange(at: text.startIndex)
    return String(text[range]).trimmingCharacters(in: .whitespacesAndNewlines)
  }
}
