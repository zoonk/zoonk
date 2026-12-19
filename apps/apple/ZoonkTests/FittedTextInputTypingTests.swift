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

  func testAKeyTypedBeforeTheLastRefusedOneIsTakenOutLeavesTheFieldToo() async throws {
    try XCTSkipIf(
      ProcessInfo.processInfo.isMacCatalystApp,
      "Exercises native iOS text input in the iPhone suite.")

    let full = String(repeating: "a", count: 40)

    for axis in [Axis.horizontal, .vertical] {
      let draft = TypingDraft(text: full)
      let window = try show(TypingHost(draft: draft, limit: full.count, axis: axis))
      try await waitForLayout(in: window)
      let field = try XCTUnwrap(
        requestViews(UIView.self, in: window).first { $0 is UITextInput && $0 is UIKeyInput })
      XCTAssertTrue(field.becomeFirstResponder())
      try await waitForTestCondition { field.isFirstResponder }

      // Queued first, so it lands between the draw of the key below and that key's correction.
      let next = Task { (field as? UIKeyInput)?.insertText("c") }
      (field as? UIKeyInput)?.insertText("b")
      await next.value

      let shown = { (field as? UITextField)?.text ?? (field as? UITextView)?.text ?? "" }
      try await waitForTestCondition("\(axis): field holds \(shown().utf16.count)") {
        shown() == full
      }
      XCTAssertEqual(draft.text, full)

      field.resignFirstResponder()
      window.isHidden = true
    }
  }

  func testAQuestionSentWithARefusedKeyStaysSent() async throws {
    try XCTSkipIf(
      ProcessInfo.processInfo.isMacCatalystApp,
      "Exercises native iOS text input in the iPhone suite.")

    let draft = TypingDraft(text: String(repeating: "a", count: 40))
    let window = try show(
      TypingHost(draft: draft, limit: 40, axis: .vertical, onSubmit: { draft.text = "" }))
    try await waitForLayout(in: window)
    let field = try XCTUnwrap(requestViews(UITextView.self, in: window).first)
    XCTAssertTrue(field.becomeFirstResponder())
    try await waitForTestCondition { field.isFirstResponder }

    field.insertText("b")
    // The keyboard asks the field before it types Return, which is where Return submits;
    // `insertText` skips the question.
    let end = NSRange(location: field.text.utf16.count, length: 0)
    XCTAssertEqual(
      field.delegate?.textView?(field, shouldChangeTextIn: end, replacementText: "\n"), false)

    try await waitForTestCondition("Field holds \(field.text.utf16.count)") { field.text.isEmpty }
    XCTAssertEqual(draft.text, "")
  }

  /// A lesson draws in two passes: the field gets the answer from before a key, then the one with
  /// it. Taking the first lost letters and put others out of order.
  func testWordsFromBeforeAKeyDoNotUndoIt() async throws {
    try XCTSkipIf(
      ProcessInfo.processInfo.isMacCatalystApp,
      "Exercises native iOS text input in the iPhone suite.")

    let words = LateWords()
    let window = try show(LateWordsHost(words: words))
    try await waitForLayout(in: window)
    let field = try XCTUnwrap(requestViews(UITextView.self, in: window).first)
    XCTAssertTrue(field.becomeFirstResponder())
    try await waitForTestCondition { field.isFirstResponder }

    for end in 1...3 {
      field.insertText("a")
      words.passes += 1
      window.layoutIfNeeded()
      XCTAssertEqual(field.text.count, end, "The pass from before the key undid it")
      words.shown = words.typed
      window.layoutIfNeeded()
      XCTAssertEqual(field.text.count, end)
    }

    // A key its owner never takes still leaves the field.
    field.insertText("b")
    words.passes += 1
    try await waitForTestCondition("Field holds \(field.text ?? "")") { field.text == "aaa" }
  }

  /// Keys typed past a full field, at a typist's pace and faster, as the keyboard sends them. About
  /// one run in ten used to leave refused characters in the field, the text behind it at the limit.
  func testTypingPastTheLimitLeavesNoRefusedCharacterInTheField() async throws {
    try XCTSkipIf(
      ProcessInfo.processInfo.isMacCatalystApp,
      "Exercises native iOS text input in the iPhone suite.")

    let limit = 40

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

          // The field drops refused keys on its next redraw, which a busy main thread delays; keys
          // that stay never leave.
          let shown = { (field as? UITextField)?.text ?? (field as? UITextView)?.text ?? "" }
          try await waitForTestCondition(
            "\(axis), pause \(pause.map { "\($0)" } ?? "none"), run \(run): field holds \(shown().utf16.count), text \(draft.text.utf16.count)"
          ) { shown() == draft.text }
          XCTAssertEqual(draft.text.utf16.count, limit)

          field.resignFirstResponder()
          window.isHidden = true
        }
      }
    }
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

/// Words handed back to their field only when the test says so.
@Observable
private final class LateWords {
  var shown = ""
  var typed = ""
  /// Drawn, so a change draws the field again with the words it was last handed.
  var passes = 1
}

private struct LateWordsHost: View {
  let words: LateWords

  var body: some View {
    MultilineTextField(
      text: Binding(get: { words.shown }, set: { words.typed = $0 }), lines: 1...words.passes,
      label: Text(verbatim: "Answer"))
  }
}

private struct TypingHost: View {
  @Bindable var draft: TypingDraft
  let limit: Int
  let axis: Axis
  var onSubmit: @MainActor () -> Void = {}

  var body: some View {
    if axis == .horizontal {
      FittedTextInput(text: $draft.text, limit: limit) { text, selection in
        TextField(text: text, selection: selection) { Text(verbatim: "Name") }
      }
    } else {
      MultilineTextField(
        text: $draft.text, limit: limit, label: Text(verbatim: "Goal"), onSubmit: onSubmit)
    }
  }
}
