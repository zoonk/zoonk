import Foundation

public nonisolated struct TextEdit {
  public let before: Substring
  public let removed: Substring
  public let inserted: Substring
  public let after: Substring

  public init(from old: String, to new: String, insertionEnd: String.Index? = nil) {
    // Use the caret to disambiguate identical text on both sides of the edit.
    var oldEnd = old.endIndex
    var newEnd = new.endIndex

    if let insertionEnd, insertionEnd <= new.endIndex {
      let tail = new[insertionEnd...]
      let start = old.index(oldEnd, offsetBy: -tail.count, limitedBy: old.startIndex)
      if let start, old[start...] == tail {
        oldEnd = start
        newEnd = tail.startIndex
      }
    }

    var oldStart = old.startIndex
    var newStart = new.startIndex

    while oldStart < oldEnd, newStart < newEnd, old[oldStart] == new[newStart] {
      old.formIndex(after: &oldStart)
      new.formIndex(after: &newStart)
    }

    while oldEnd > oldStart, newEnd > newStart {
      let oldPrevious = old.index(before: oldEnd)
      let newPrevious = new.index(before: newEnd)
      guard old[oldPrevious] == new[newPrevious] else { break }
      oldEnd = oldPrevious
      newEnd = newPrevious
    }

    before = old[..<oldStart]
    removed = old[oldStart..<oldEnd]
    inserted = new[newStart..<newEnd]
    after = old[oldEnd...]
  }

  public func fitted(to limit: Int, digitsOnly: Bool = false) -> (text: String, caret: Int) {
    let proposed = inserted.base
    var room = limit - before.utf16.count - after.utf16.count
    var kept = ""
    var start = inserted.startIndex

    while start < inserted.endIndex {
      let end = proposed.index(after: start)
      let piece = proposed[start..<end]
      start = end

      if digitsOnly, piece.first.map(Self.isDigit) != true { continue }

      let length = piece.utf16.count
      guard length <= room, piece.unicodeScalars.last != "\u{200D}" else { break }

      kept.append(contentsOf: piece)
      room -= length
    }

    if kept.isEmpty, !inserted.isEmpty {
      return (String(before) + removed + after, before.utf16.count + removed.utf16.count)
    }

    return (String(before) + kept + after, before.utf16.count + kept.utf16.count)
  }

  public static func isDigit(_ character: Character) -> Bool {
    character.asciiValue.map { (48...57).contains($0) } ?? false
  }
}
