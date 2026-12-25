import Foundation

extension LanguageExercise {
  /// How the fill-in-the-blank sentence reads in Latin letters, with a gap where the first answer
  /// goes, so it doesn't give the answer away. Main's `getTemplateRomanization`.
  public var templateReading: String? {
    let answer = content.answers?.first ?? ""
    var sentence = content.template ?? ""

    if let blank = sentence.range(of: "[BLANK]") {
      sentence.replaceSubrange(blank, with: answer)
    }

    return Self.gapped(
      content.romanizations?[sentence], answer: content.romanizations?[answer])
  }

  static func gapped(_ sentence: String?, answer: String?) -> String? {
    guard let sentence, !sentence.isEmpty else { return nil }
    guard let answer, !answer.isEmpty else { return sentence }

    let word = NSRegularExpression.escapedPattern(for: answer)
    let gap = sentence.range(
      of: #"(?<=\s|^|["'«「])\#(word)(?=\s|[.,!?;:)"'»」]|$)"#,
      options: [.regularExpression, .caseInsensitive])

    return gap.map { sentence.replacingCharacters(in: $0, with: "____") } ?? sentence
  }
}
