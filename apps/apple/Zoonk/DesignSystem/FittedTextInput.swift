import SwiftUI

struct FittedTextInput<Content: View>: View {
  @Binding var text: String
  let limit: Int
  var digitsOnly = false
  @ViewBuilder let content: (Binding<String>, Binding<TextSelection?>) -> Content

  @State private var selection: TextSelection?
  @State private var pending: String?

  var body: some View {
    content(typed, $selection)
      .onChange(of: pending) {
        if let pending {
          correct(pending)
        }
      }
  }

  private var typed: Binding<String> {
    Binding {
      pending ?? text
    } set: { next in
      if next.utf16.count <= limit, !digitsOnly || next.allSatisfy(TextEdit.isDigit) {
        pending = nil
        text = next
      } else {
        // SwiftUI must see the proposed value before a correction can redraw a refused edit.
        pending = next
      }
    }
  }

  private func correct(_ proposed: String) {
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

extension View {
  func fitsAlertText(_ text: Binding<String>, limit: Int) -> some View {
    onChange(of: text.wrappedValue) { old, proposed in
      if proposed.utf16.count > limit {
        text.wrappedValue = TextEdit(from: old, to: proposed).fitted(to: limit).text
      }
    }
  }
}
