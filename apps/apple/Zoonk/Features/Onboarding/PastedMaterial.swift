import Foundation

/// Main's `toPastedMaterial`: what a paste into the words becomes. A lone link is a link to read,
/// and a long paste is text to read, so nothing is cut at the words' limit; anything else stays in
/// the words.
nonisolated enum PastedMaterial: Equatable {
  case inline
  case link(String)
  case text(String)

  /// Core's `PASTE_AS_MATERIAL_LENGTH`, in UTF-16 units as the words' limit counts.
  static let asMaterialLength = 1_000
  /// Core's `MAX_PASTED_TEXT_LENGTH`: a longer paste is refused whole.
  static let maxTextLength = 200_000

  /// `edit` is the field's change: what it held, what the paste replaced and what it inserted.
  /// One character is typing, never a paste.
  init(_ edit: TextEdit, limit: Int) {
    guard edit.inserted.count > 1 else {
      self = .inline
      return
    }

    let pasted = String(edit.inserted)

    if let url = Self.link(in: pasted) {
      self = .link(url)
      return
    }

    let text = pasted.trimmingCharacters(in: .whitespacesAndNewlines)

    if !text.isEmpty, text.utf16.count >= Self.asMaterialLength || !Self.fits(edit, limit: limit) {
      self = .text(text)
    } else {
      self = .inline
    }
  }

  /// Whether the words still fit their limit with the paste in place of what it replaces.
  static func fits(_ edit: TextEdit, limit: Int) -> Bool {
    edit.before.utf16.count + edit.inserted.utf16.count + edit.after.utf16.count <= limit
  }

  /// Main's longest title for pasted text, as its chip and its upload name it.
  static let titleLength = 120

  /// A pasted text is named by its first line that has words, cut at a word with "…" past
  /// `titleLength`.
  static func title(of text: String) -> String {
    let line =
      text.split(whereSeparator: \.isNewline)
      .lazy
      .map { $0.trimmingCharacters(in: .whitespaces) }
      .first { !$0.isEmpty } ?? ""

    guard line.count > titleLength else {
      return line
    }

    let kept = line.prefix(titleLength - 1)
    let word = kept.lastIndex(where: \.isWhitespace).map { kept[..<$0] } ?? kept
    return word.trimmingCharacters(in: .whitespaces) + "…"
  }

  /// One http(s) address and nothing else.
  private static func link(in pasted: String) -> String? {
    let url = pasted.trimmingCharacters(in: .whitespacesAndNewlines)

    guard !url.isEmpty, !url.contains(where: \.isWhitespace),
      let components = URLComponents(string: url),
      let scheme = components.scheme?.lowercased(), scheme == "http" || scheme == "https",
      components.host?.isEmpty == false
    else {
      return nil
    }

    return url
  }
}
