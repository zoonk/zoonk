import SwiftUI

nonisolated struct TextEdit {
  let before: Substring
  let removed: Substring
  let inserted: Substring
  let after: Substring

  init(from old: String, to new: String, insertionEnd: String.Index? = nil) {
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

  func fitted(to limit: Int, digitsOnly: Bool = false) -> (text: String, caret: Int) {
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

  static func isDigit(_ character: Character) -> Bool {
    character.asciiValue.map { (48...57).contains($0) } ?? false
  }
}

/// Main's near-limit count: a capped field says how many characters it still takes once the
/// learner is within its last fifth, 100 at most, counted in UTF-16 units as the cap counts them.
nonisolated enum CharactersLeft {
  static func shown(in text: String, limit: Int) -> Int? {
    let left = max(0, limit - text.utf16.count)
    let window = min(100, (limit + 4) / 5)

    return left <= window ? left : nil
  }
}

private enum CountLayout: Equatable {
  case opening
  case fullWidth
  case held(CGFloat)

  var height: CGFloat? {
    if case .held(let height) = self { return height }
    return nil
  }
}

/// A field that takes at most `limit` characters, drawn by `content` from the binding and
/// selection it's handed. Near the limit, the field's trailing end shows how many are left, beside
/// the text so it never covers it: centered on a single line or in the bottom corner of a field
/// that grows (`axis: .vertical`). A growing field makes room for the count only while it shows
/// and keeps its height when the text rewraps. A code of exact length (`digitsOnly`) shows none.
struct FittedTextInput<Content: View>: View {
  @Binding var text: String
  let limit: Int
  var digitsOnly = false
  var axis: Axis = .horizontal
  var growsWithText = false
  var opensWithCaretAtEnd = false
  @ViewBuilder let content: (Binding<String>, Binding<TextSelection?>) -> Content

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @State private var selection: TextSelection?
  @State private var placedOpeningCaret = false
  @State private var pending: String?
  @State private var countLayout: CountLayout = .opening

  var body: some View {
    let field = content(typed, $selection)
      .onChange(of: selection) { _, next in
        guard opensWithCaretAtEnd, !placedOpeningCaret, next?.isInsertion == true else { return }

        // A growing field publishes its own caret as it takes focus, replacing an earlier one.
        placedOpeningCaret = true
        selection = TextSelection(insertionPoint: text.endIndex)
      }

    if digitsOnly {
      field
    } else {
      let left = CharactersLeft.shown(in: text, limit: limit)
      let isMultiline = axis == .vertical
      let holdsHeight = isMultiline && growsWithText
      let measuring = holdsHeight && left != nil && countLayout == .fullWidth
      let visible = measuring ? nil : left

      field
        .padding(.trailing, !isMultiline || visible != nil ? gutter : 0)
        .frame(height: holdsHeight && left != nil ? countLayout.height : nil)
        .overlay(alignment: isMultiline ? .bottomTrailing : .trailing) {
          if let left = visible {
            Text(left, format: .number)
              .typeStyle(Self.countStyle)
              .foregroundStyle(left == 0 ? .destructiveText : .mutedForeground)
              .lineLimit(1...1)
              .fixedSize()
              .allowsHitTesting(false)
              .accessibilityHidden(true)
          }
        }
        .onGeometryChange(for: CountLayout?.self) { proxy in
          guard holdsHeight else { return nil }
          if left == nil { return .fullWidth }
          if measuring, proxy.size.height > 0 { return .held(proxy.size.height) }
          return nil
        } action: { next in
          if let next { countLayout = next }
        }
        .accessibilityHint(hint(left), isEnabled: left != nil)
        .onChange(of: left == 0) { _, isFull in
          if isFull {
            AccessibilityNotification.Announcement(
              String(
                localized: "No characters left", table: "DesignSystem",
                comment: "VoiceOver: a text field took all the characters it can")
            ).post()
          }
        }
    }
  }

  /// Main's line count under a written answer: data type, so the digits keep their width.
  private static var countStyle: TypeStyle { .data }

  /// Room for three digits beside the text, the most the count shows.
  private var gutter: CGFloat {
    8 + Self.countStyle.width(of: "000", dynamicTypeSize: dynamicTypeSize, legibility: legibility)
  }

  private func hint(_ left: Int?) -> Text {
    guard let left else {
      return Text(verbatim: "")
    }

    return left == 0
      ? Text(
        "No characters left", tableName: "DesignSystem",
        comment: "VoiceOver: a text field took all the characters it can")
      : Text(
        "\(left) characters left", tableName: "DesignSystem",
        comment: "VoiceOver: how many more characters a text field takes, near its limit")
  }

  private var typed: Binding<String> {
    Binding {
      pending ?? text
    } set: { next in
      if next.utf16.count <= limit, !digitsOnly || next.allSatisfy(TextEdit.isDigit) {
        pending = nil
        text = next
      } else {
        // SwiftUI must draw the refused edit before a correction can redraw it, so the correction
        // runs on the next turn. An `onChange` of `pending` can't run it: after a text field's own
        // edit SwiftUI sometimes never calls it, leaving the refused characters in the field.
        pending = next
        Task { correct() }
      }
    }
  }

  private func correct() {
    guard let proposed = pending else {
      return
    }

    let insertionEnd: String.Index?
    if case .selection(let range) = selection?.indices, range.isEmpty,
      range.upperBound <= proposed.endIndex
    {
      insertionEnd = range.upperBound
    } else {
      insertionEnd = nil
    }

    let edit = TextEdit(from: text, to: proposed, insertionEnd: insertionEnd)
    let fitted = edit.fitted(to: limit, digitsOnly: digitsOnly)
    if text != fitted.text {
      text = fitted.text
    }

    pending = nil
    selection = TextSelection(
      insertionPoint: String.Index(utf16Offset: fitted.caret, in: fitted.text))
  }
}
