import SwiftUI

struct NumericFieldText {
  var displayed: String { display(raw) }
  let prefix: String
  private let raw: String

  init(_ text: String, prefix unit: String?, locale: Locale = .appLanguage) {
    raw = text
    guard let unit, let gap = ActivityNumberFormat.moneySignGap(unit, locale: locale) else {
      prefix = ""
      return
    }
    prefix = unit + gap
  }

  fileprivate func display(_ text: String) -> String {
    guard !prefix.isEmpty else { return text }
    if let first = text.first, "-−+".contains(first) {
      return (first == "+" ? "+" : "−") + prefix + text.dropFirst()
    }
    return text.isEmpty ? "" : prefix + text
  }

  func read(_ input: String) -> String {
    guard !prefix.isEmpty else { return input }
    if let range = input.range(of: prefix) {
      return input.replacingCharacters(in: range, with: "")
    }
    guard !raw.isEmpty else { return input }

    let edit = TextEdit(from: displayed, to: input)
    let sign = raw.prefix(Self.signLength(raw))
    let digits = raw.dropFirst(sign.count)
    if digits.isEmpty, edit.removed.count == 1, edit.inserted.isEmpty {
      return String(digits)
    }
    return String(sign.prefix(edit.before.count)) + edit.inserted + digits.suffix(edit.after.count)
  }

  fileprivate func caret(after input: String, in formatted: String) -> String.Index {
    let edit = TextEdit(from: displayed, to: input)
    if edit.inserted.isEmpty, formatted == displayed {
      return formatted.index(formatted.startIndex, offsetBy: Self.signLength(formatted))
    }
    if edit.removed.contains(prefix), !edit.inserted.isEmpty {
      return formatted.endIndex
    }
    let trailing = edit.after.count
    let start = min(formatted.count, prefix.count + Self.signLength(formatted))
    return formatted.index(formatted.startIndex, offsetBy: max(start, formatted.count - trailing))
  }

  private static func signLength(_ text: String) -> Int {
    text.first.map { "-−+".contains($0) } == true ? 1 : 0
  }
}

@MainActor
struct NumericFieldEditor: DynamicProperty {
  @State var selection: TextSelection?
  @State private var pending: String?

  func binding(_ field: NumericFieldText, onChange: @escaping (String) -> Void) -> Binding<String> {
    Binding {
      pending ?? field.displayed
    } set: { input in
      let raw = field.read(input)
      onChange(raw)
      let formatted = field.display(raw)
      guard input != formatted else {
        pending = nil
        return
      }

      // SwiftUI keeps a focused field's own edit until a subsequent update replaces it.
      pending = input
      Task {
        guard pending == input else { return }
        pending = nil
        selection = TextSelection(
          insertionPoint: field.caret(after: input, in: formatted))
      }
    }
  }
}
