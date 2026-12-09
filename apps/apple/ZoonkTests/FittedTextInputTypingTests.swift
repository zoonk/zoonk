import SwiftUI
import XCTest

@testable import Zoonk

@MainActor
final class FittedTextInputTypingTests: XCTestCase {
  func testTypingInAPrefilledSheetAppendsToTheDraft() async throws {
    try await readsWhatVoiceOverReads()

    let editing = TextEditing(
      title: Text(verbatim: "Edit memory"), label: Text(verbatim: "Memory"), limit: 80,
      multiline: true, value: "I sketch on weekends.\nI use ink and watercolor.",
      save: { _ in true }
    )
    let window = try show(EditSheetHost(editing: editing))
    try await activate("Edit", in: window)
    try await waitForTestCondition("The text in the sheet did not take focus") {
      self.requestViews(UITextView.self, in: window).contains { $0.isFirstResponder }
    }
    let field = try XCTUnwrap(
      requestViews(UITextView.self, in: window).first { $0.isFirstResponder })

    field.insertText(" Again.")

    XCTAssertEqual(editing.text, editing.value + " Again.")

    field.selectedRange = NSRange(location: 1, length: 0)
    field.insertText(" still")

    XCTAssertEqual(editing.text, "I still sketch on weekends.\nI use ink and watercolor. Again.")
  }

  /// Keys typed past a full field, at a typist's pace and faster, as the keyboard sends them. About
  /// one run in ten used to leave refused characters in the field, the text behind it at the limit.
  func testTypingPastTheLimitLeavesNoRefusedCharacterInTheField() async throws {
    try XCTSkipIf(
      ProcessInfo.processInfo.isMacCatalystApp,
      "Exercises native iOS text input in the iPhone suite.")

    let limit = 40
    var misses: [String] = []

    for axis in [Axis.horizontal, .vertical] {
      for pause in [nil, Duration.zero, .milliseconds(4)] {
        for run in 0..<6 {
          let draft = TypingDraft(text: String(repeating: "a", count: limit - 12))
          let window = try show(TypingHost(draft: draft, limit: limit, axis: axis))
          try await waitForLayout(in: window)
          let field = try XCTUnwrap(
            requestViews(UIView.self, in: window).first { $0 is UITextInput && $0 is UIKeyInput })
          XCTAssertTrue(field.becomeFirstResponder())
          try await waitForTestCondition { field.isFirstResponder }

          for character in "abcdefghijklmnopqrstuvwxyz01234" {
            (field as? UIKeyInput)?.insertText(String(character))
            if let pause {
              try await Task.sleep(for: pause)
            }
          }

          // A refused character that stays never leaves on its own, so a settled field is enough.
          try await Task.sleep(for: .milliseconds(300))
          let shown = (field as? UITextField)?.text ?? (field as? UITextView)?.text ?? ""

          if shown != draft.text || draft.text.utf16.count != limit {
            misses.append(
              "\(axis), pause \(pause.map { "\($0)" } ?? "none"), run \(run): field holds \(shown.utf16.count), text \(draft.text.utf16.count)"
            )
          }

          field.resignFirstResponder()
          window.isHidden = true
        }
      }
    }

    XCTAssertEqual(misses, [])
  }
}

private struct EditSheetHost: View {
  let editing: TextEditing
  @State private var presented: TextEditing?

  var body: some View {
    Button("Edit") { presented = editing }
      .editTextSheet($presented)
  }
}

@Observable
private final class TypingDraft {
  var text: String

  init(text: String) {
    self.text = text
  }
}

private struct TypingHost: View {
  @Bindable var draft: TypingDraft
  let limit: Int
  let axis: Axis

  var body: some View {
    if axis == .horizontal {
      FittedTextInput(text: $draft.text, limit: limit) { text, selection in
        TextField(text: text, selection: selection) { Text(verbatim: "Name") }
      }
    } else {
      MultilineTextField(
        text: $draft.text, limit: limit, label: Text(verbatim: "Goal"), onSubmit: {})
    }
  }
}
