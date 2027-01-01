extension FencedCode {
  private static let openedBy: [Character: Character] = [")": "(", "]": "[", "}": "{"]

  /// Main's `listCopiedParts`: the marked lines worth a button of their own, by the line they start
  /// at. With everything marked, the file's own button copies the same. `lines` is the code as
  /// `CodeHighlight` reads it.
  public func copiedParts(in lines: [[CodeHighlight.Token]]) -> [Int: String] {
    let written = code.split(separator: "\n", omittingEmptySubsequences: false)
    let parts = marked.compactMap { range -> (Int, String)? in
      let shown = range.clamped(to: 1...written.count)
      guard range.lowerBound <= written.count, range.count < written.count,
        Self.closesItself(lines[(shown.lowerBound - 1)..<shown.upperBound].flatMap(\.self))
      else { return nil }

      return (
        shown.lowerBound,
        written[(shown.lowerBound - 1)..<shown.upperBound].joined(separator: "\n")
      )
    }
    return Dictionary(parts, uniquingKeysWith: { first, _ in first })
  }

  /// Half of what a bracket opens breaks the file it's pasted in.
  private static func closesItself(_ tokens: [CodeHighlight.Token]) -> Bool {
    var open: [Character] = []

    for token in tokens where token.kind != .comment && token.kind != .string {
      for mark in token.text {
        if openedBy.values.contains(mark) {
          open.append(mark)
        } else if let opening = openedBy[mark], open.popLast() != opening {
          return false
        }
      }
    }

    return open.isEmpty
  }
}
