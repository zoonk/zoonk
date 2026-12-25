import Foundation

public struct ShortWritingFields: PracticeTool {
  public static let template = "shortWriting"
  public struct Part: Decodable, Sendable, Identifiable {
    public let id, label, sample: String
    public let original: String?
  }
  public let parts: [Part]
  public let situation: String
  public var explores: Bool { true }
  public var requestsFeedback: Bool { true }

  public static let limit = 240

  public func complete(_ answer: ActivityAnswer) -> Bool {
    guard answer.kind == "assignment", let pairs = answer.pairs, pairs.count == parts.count,
      pairs.values.allSatisfy({ $0.utf16.count <= Self.limit })
    else { return false }
    return distance(answer) == 0
  }

  public func retry(_ answer: ActivityAnswer) -> ActivityAnswer? { answer }

  /// How many parts still need words of the learner's own.
  private func distance(_ answer: ActivityAnswer?) -> Double {
    let pairs = answer?.kind == "assignment" ? answer?.pairs ?? [:] : [:]
    let sources = [situation] + parts.compactMap(\.original)
    let copies = Set(
      ([sources.joined(separator: " ")] + sources).flatMap { line in
        ([line] + line.components(separatedBy: CharacterSet(charactersIn: ".!?。！？\n"))).map(key)
      })
    let attempts = parts.compactMap { part -> String? in
      guard let text = pairs[part.id] else { return nil }
      let normalized = key(text)
      guard !copies.contains(normalized),
        normalized.unicodeScalars.dropLast().contains(where: CharacterSet.letters.contains)
      else { return nil }
      return normalized
    }
    return Double(parts.count - Set(attempts).count)
  }

  private func key(_ text: String) -> String {
    let normalized = text.precomposedStringWithCompatibilityMapping.lowercased()
    return String(
      normalized.unicodeScalars.filter {
        switch $0.properties.generalCategory {
        case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
          .decimalNumber, .letterNumber, .otherNumber:
          true
        default: false
        }
      })
  }
}
