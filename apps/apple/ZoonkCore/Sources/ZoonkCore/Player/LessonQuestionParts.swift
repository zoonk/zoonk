import Foundation

/// Main's `splitQuestionData`: in a question with a table or a code block, the last run of prose
/// lines asks, and the rest is its data.
public struct LessonQuestionParts: Equatable, Sendable {
  public let data: String?
  public let question: String

  public init(data: String?, question: String) {
    self.data = data
    self.question = question
  }

  public init(_ text: String) {
    let lines = RichTextBlock.lines(text)
    let dataLines = RichTextBlock.tableLines(lines).union(CodeFence.lines(in: lines))

    guard !dataLines.isEmpty else {
      self.init(data: nil, question: text)
      return
    }

    let isProse = { (index: Int) in
      !dataLines.contains(index) && !lines[index].trimmingCharacters(in: .whitespaces).isEmpty
    }

    guard let end = lines.indices.last(where: isProse) else {
      self.init(data: text, question: "")
      return
    }

    let start = (lines.indices.last { $0 < end && !isProse($0) } ?? -1) + 1
    let data = (lines[..<start] + lines[(end + 1)...]).joined(separator: "\n")

    self.init(
      data: data.trimmingCharacters(in: .whitespacesAndNewlines),
      question: lines[start...end].joined(separator: "\n"))
  }
}
