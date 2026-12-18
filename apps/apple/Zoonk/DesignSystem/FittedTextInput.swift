import SwiftUI

private enum CountLayout: Equatable {
  case opening
  case fullWidth
  case held(CGFloat)

  var height: CGFloat? {
    if case .held(let height) = self { return height }
    return nil
  }
}

private struct RefusedEdit {
  let id = UUID()
  let accepted: String
  let text: String
}

/// A field that takes at most `limit` characters, drawn by `content` from the binding and
/// selection it's handed. Near the limit, the field shows how many are left beside the text, so it
/// never covers it. A single line keeps room for the count at its trailing end and centers it
/// there. A field of several lines (`axis: .vertical`) keeps the text's full width and puts the
/// count in a small row under its last line, at the text's trailing edge. A field that grows with
/// its text (`growsWithText`) keeps the height its text takes as the count appears, so the row
/// moves nothing outside it and the text scrolls up by the row; one that opens with the count lays
/// the row out from the start. A code of exact length (`digitsOnly`) shows none, nor does a field
/// main draws without one (`showsCount`).
struct FittedTextInput<Content: View>: View {
  @Binding var text: String
  let limit: Int
  var digitsOnly = false
  var showsCount = true
  var axis: Axis = .horizontal
  var growsWithText = false
  var opensWithCaretAtEnd = false
  @ViewBuilder let content: (Binding<String>, Binding<TextSelection?>) -> Content

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @State private var selection: TextSelection?
  @State private var placedOpeningCaret = false
  @State private var refused: RefusedEdit?
  @State private var countLayout: CountLayout = .opening

  var body: some View {
    let _ = correctOnceDrawn()
    let field = content(typed, $selection)
      .onChange(of: selection) { _, next in
        guard opensWithCaretAtEnd, !placedOpeningCaret, next?.isInsertion == true else { return }

        // A growing field publishes its own caret as it takes focus, replacing an earlier one.
        placedOpeningCaret = true
        selection = TextSelection(insertionPoint: text.endIndex)
      }

    if digitsOnly || !showsCount {
      field
    } else {
      let left = CharactersLeft.shown(in: text, limit: limit)

      Group {
        if axis == .vertical {
          let grows = growsWithText
          let holds = grows && left != nil
          // The count's first pass lays the text out alone, to measure the height the box keeps.
          let measuring = holds && countLayout == .fullWidth
          let held = holds ? countLayout.height : nil

          VStack(alignment: .trailing, spacing: 0) {
            field
              .frame(
                minHeight: held.map { _ in 0 }, maxHeight: held.map { _ in .infinity },
                alignment: .top)

            if let left, !measuring {
              count(left)
            }
          }
          .frame(height: held)
          .onGeometryChange(for: CountLayout?.self) { proxy in
            if !grows { return nil }
            if left == nil { return .fullWidth }
            if measuring, proxy.size.height > 0 { return .held(proxy.size.height) }
            return nil
          } action: { next in
            if let next { countLayout = next }
          }
        } else {
          field
            .padding(.trailing, gutter)
            .overlay(alignment: .trailing) {
              if let left {
                count(left)
              }
            }
        }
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

  private func count(_ left: Int) -> some View {
    Text(left, format: .number)
      .typeStyle(Self.countStyle)
      .foregroundStyle(left == 0 ? .destructiveText : .mutedForeground)
      .lineLimit(1...1)
      .fixedSize()
      .allowsHitTesting(false)
      .accessibilityHidden(true)
  }

  /// Main's line count under a written answer: data type, so the digits keep their width.
  private static var countStyle: TypeStyle { .data }

  /// Room for three digits beside a single line's text, the most the count shows.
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
      refused?.text ?? text
    } set: { next in
      if next.utf16.count <= limit, !digitsOnly || next.allSatisfy(TextEdit.isDigit) {
        refused = nil
        text = next
      } else {
        refused = RefusedEdit(accepted: text, text: next)
      }
    }
  }

  /// SwiftUI takes a refused edit out of the field only once it has drawn that edit: corrected
  /// sooner, its characters stay for good. So the draw asks for the correction, which leaves a key
  /// that lands before it runs to that key's own draw. `onChange` can't ask: SwiftUI skips it for
  /// some keys of fast typing, and those stay.
  private func correctOnceDrawn() {
    guard let refused else { return }
    Task { correct(refused) }
  }

  private func correct(_ drawn: RefusedEdit) {
    guard drawn.id == refused?.id else { return }

    // Changed since, as a question sent with Return clears its field: there's nothing to correct.
    guard drawn.accepted == text else {
      refused = nil
      return
    }

    let proposed = drawn.text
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

    refused = nil
    selection = TextSelection(
      insertionPoint: String.Index(utf16Offset: fitted.caret, in: fitted.text))
  }
}
