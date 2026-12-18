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
    var endsAtCaret = false

    if let insertionEnd, insertionEnd <= new.endIndex {
      let tail = new[insertionEnd...]
      let start = old.index(oldEnd, offsetBy: -tail.count, limitedBy: old.startIndex)
      if let start, old[start...] == tail {
        oldEnd = start
        newEnd = tail.startIndex
        endsAtCaret = true
      }
    }

    var oldStart = old.startIndex
    var newStart = new.startIndex

    while oldStart < oldEnd, newStart < newEnd, old[oldStart] == new[newStart] {
      old.formIndex(after: &oldStart)
      new.formIndex(after: &newStart)
    }

    while !endsAtCaret, oldEnd > oldStart, newEnd > newStart {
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

  /// `inserted` in place of `range` of `old`, as a paste says it: what it held and what it
  /// replaced, never a guess from the text on either side.
  public init(_ old: String, replacing range: Range<String.Index>, with inserted: String) {
    let new = String(old[..<range.lowerBound]) + inserted + String(old[range.upperBound...])
    let start = old[..<range.lowerBound].utf16.count

    before = old[..<range.lowerBound]
    removed = old[range]
    self.inserted =
      new[
        String.Index(
          utf16Offset: start, in: new)..<String.Index(
            utf16Offset: start + inserted.utf16.count, in: new)]
    after = old[range.upperBound...]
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

/// Main's near-limit count: a capped field says how many characters it still takes once the
/// learner is within its last fifth, 100 at most, counted in UTF-16 units as the cap counts them.
public nonisolated enum CharactersLeft {
  public static func shown(in text: String, limit: Int) -> Int? {
    let left = max(0, limit - text.utf16.count)
    let window = min(100, (limit + 4) / 5)

    return left <= window ? left : nil
  }
}
