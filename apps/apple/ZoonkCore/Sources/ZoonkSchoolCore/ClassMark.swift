/// A class's name for its circle, as short as a teacher says it: "7B", "3ªA" for "3ª série A". The
/// web's `getClassMark`, by the same table, `class-marks.json`.
public func classMark(_ name: String) -> String {
  let joined = name.filter { !$0.isWhitespace }
  if joined.unicodeScalars.count <= mostLetters { return joined }

  let words = name.split { character in
    character.isWhitespace || "/,()|:".contains(character)
      || character.unicodeScalars.allSatisfy { $0.properties.generalCategory == .dashPunctuation }
  }.map(String.init)

  if let whole = words.first(where: isWholeName) { return whole }
  if let last = words.last, isWholeEnding(last) { return last }

  if let hour = words.firstIndex(where: {
    ["block", "hour", "period"].contains($0.lowercased())
  }), words.indices.contains(hour + 1), words[hour + 1].unicodeScalars.allSatisfy(isNumber) {
    return shorten(words[hour]) + words[hour + 1]
  }

  let telling = words.filter { !$0.unicodeScalars.allSatisfy(\.properties.isLowercaseLetter) }
  let kept = telling.isEmpty ? words : telling
  guard let only = kept.first else { return "" }

  if kept.count == 1, !hasDigit(only) {
    return shorten(only) + String(cut(only, 2).unicodeScalars.dropFirst())
  }

  let parts = kept.map(shorten)
  let fitting = keepWhatFits(parts)
  return fitting.isEmpty ? cut(parts[0], mostLetters) : fitting
}

private let mostLetters = 4

private func cut(_ text: String, _ most: Int) -> String {
  String(String.UnicodeScalarView(text.unicodeScalars.prefix(most)))
}

private func shorten(_ word: String) -> String {
  hasDigit(word) ? word : cut(word, 1).uppercased()
}

private func isNumber(_ scalar: Unicode.Scalar) -> Bool {
  switch scalar.properties.generalCategory {
  case .decimalNumber, .letterNumber, .otherNumber: true
  default: false
  }
}

private func hasDigit(_ word: String) -> Bool { word.unicodeScalars.contains(where: isNumber) }

/// "10A" and "B12" wherever they are.
private func isWholeName(_ word: String) -> Bool {
  let digits = word.unicodeScalars.filter(isNumber).count
  let letters = word.unicodeScalars.filter { $0.properties.generalCategory == .uppercaseLetter }
  guard letters.count == 1, digits + 1 == word.unicodeScalars.count else { return false }
  return word.unicodeScalars.last == letters.first && (1...2).contains(digits)
    || word.unicodeScalars.first == letters.first && (1...3).contains(digits)
}

/// "7b" at the end, since "6e" at the start is only the grade.
private func isWholeEnding(_ word: String) -> Bool {
  let digits = word.unicodeScalars.dropLast()
  return word.unicodeScalars.last?.properties.isLowercaseLetter == true
    && (1...2).contains(digits.count) && digits.allSatisfy(isNumber)
}

/// What tells a class apart first: its numbers, then its last word, then its first.
private func keepWhatFits(_ parts: [String]) -> String {
  func rank(_ index: Int) -> Int {
    if hasDigit(parts[index]) { return 0 }
    return index == parts.count - 1 ? 1 : index == 0 ? 2 : 3
  }

  var kept: [Int] = []
  var length = 0

  for index in parts.indices.sorted(by: { (rank($0), $0) < (rank($1), $1) }) {
    let letters = parts[index].unicodeScalars.count
    if length + letters <= mostLetters {
      kept.append(index)
      length += letters
    }
  }

  return kept.sorted().map { parts[$0] }.joined()
}

extension Unicode.Scalar.Properties {
  fileprivate var isLowercaseLetter: Bool { generalCategory == .lowercaseLetter }
}
