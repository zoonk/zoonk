import Foundation
import SwiftUI

/// The lines a code runner's or tracer's program reads, one per typed line, as core's
/// `program-input.ts` defines them.
enum ProgramInput {
  /// What a learner's run may send, as core's `programInputSchema` takes it.
  static let maxLines = 100
  static let maxLineLength = 1000

  /// Core's `READ_CALLS`, with JavaScript's ASCII `\w`.
  private static let readCalls: [String: NSRegularExpression] = [
    "javascript": try! NSRegularExpression(pattern: #"(?<![A-Za-z0-9_$.])prompt\s*\("#),
    "python": try! NSRegularExpression(pattern: #"(?<![A-Za-z0-9_.])input\s*\("#),
  ]

  /// Core's `STRINGS` and `COMMENTS`: a read call written in a string or a comment reads nothing.
  private static let strings = try! NSRegularExpression(
    pattern: #""(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`"#)
  private static let comments: [String: NSRegularExpression] = [
    "javascript": try! NSRegularExpression(pattern: #"//.*"#),
    "python": try! NSRegularExpression(pattern: #"#.*"#),
  ]

  private static func replacing(
    _ regex: NSRegularExpression?, in text: String, with template: String
  )
    -> String
  {
    guard let regex else { return text }
    return regex.stringByReplacingMatches(
      in: text, range: NSRange(text.startIndex..., in: text), withTemplate: template)
  }

  /// Core's `inputReadByStep`: how many input lines the program has read once each trace step's
  /// line has run. Each `input(` (Python) or `prompt(` (JavaScript) on a line, outside its strings
  /// and comments, reads one, and the
  /// checker holds a trace to what the program really read.
  static func readByStep(code: String, language: String, lines traced: [Int]) -> [Int] {
    guard let calls = readCalls[language] else {
      return traced.map { _ in 0 }
    }

    let lines = code.components(separatedBy: "\n")
    var total = 0

    return traced.map { line in
      let source = lines.indices.contains(line - 1) ? lines[line - 1] : ""
      let text = replacing(
        comments[language], in: replacing(strings, in: source, with: "\"\""), with: "")
      total += calls.numberOfMatches(in: text, range: NSRange(text.startIndex..., in: text))
      return total
    }
  }

  /// A field's text as the lines a run sends: each line as typed, cut to what a run may send.
  /// The server counts a line's length in UTF-16 units, as JavaScript does.
  static func lines(_ text: String) -> [String] {
    text.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline)
      .prefix(maxLines)
      .map { String(decoding: $0.utf16.prefix(maxLineLength), as: UTF16.self) }
  }

  /// The lines a run sends for what the field holds: blank lines at the end, such as a Return
  /// pressed after the last line, leave the activity's own lines.
  static func runLines(_ lines: [String], activity: [String]) -> [String] {
    EditorSource.sameInput(withoutTrailingBlanks(lines), withoutTrailingBlanks(activity))
      ? activity : lines
  }

  private static func withoutTrailingBlanks(_ lines: [String]) -> [String] {
    var lines = lines

    while lines.last?.isEmpty == true {
      lines.removeLast()
    }

    return lines
  }

  static func text(_ lines: [String]) -> String {
    lines.joined(separator: "\n")
  }
}

/// Where a tracer's input line is at the step shown.
enum ProgramInputMark: Equatable {
  case unread, readNow, read

  /// `readNow` is the lines the step's own line read; every line before them was read earlier.
  static func marks(count: Int, readNow: Range<Int>) -> [Self] {
    (0..<count).map { index in
      index < readNow.lowerBound ? .read : readNow.contains(index) ? .readNow : .unread
    }
  }
}

/// The box's small label, as the output's cells label theirs.
private struct ProgramInputLabel: View {
  var body: some View {
    Text("Input", tableName: "ActivitiesCode", comment: "Label over the lines a program reads")
      .typeStyle(.meta.weight(.medium))
      .foregroundStyle(.mutedForeground)
  }
}

/// A line the learner sees typed in: an empty one shows as the Return that typed it.
private struct ProgramInputLine: View {
  let text: String

  var body: some View {
    if text.isEmpty {
      Text(verbatim: "↵")
        .foregroundStyle(.mutedForeground)
        .accessibilityLabel(
          Text(
            "Empty line", tableName: "ActivitiesCode",
            comment: "VoiceOver: an input line with nothing typed on it"))
    } else {
      Text(verbatim: text)
    }
  }
}

/// A tracer's input, under its code: the lines read before this step muted with a check, the lines
/// this step's line read highlighted as a changed variable is, the rest plain.
struct ProgramInputLines: View {
  let lines: [String]
  let readNow: Range<Int>

  var body: some View {
    let marks = ProgramInputMark.marks(count: lines.count, readNow: readNow)

    GroupBox {
      VStack(alignment: .leading, spacing: 2) {
        ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
          row(line, mark: marks[index])
        }
      }
      .padding(.horizontal, -6)
    } label: {
      ProgramInputLabel()
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Input, \(readNow.upperBound) of \(lines.count) lines read", tableName: "ActivitiesCode",
        comment: "VoiceOver: a trace's input box and how many of its lines the program has read"))
  }

  private func row(_ line: String, mark: ProgramInputMark) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 8) {
      ProgramInputLine(text: line)
        .typeStyle(.code)
        .foregroundStyle(
          mark == .read
            ? AnyShapeStyle(.mutedForeground)
            : mark == .readNow ? AnyShapeStyle(.vizHighlightText) : AnyShapeStyle(.foreground)
        )
        .frame(maxWidth: .infinity, alignment: .leading)

      Image(systemName: "checkmark")
        .typeStyle(.meta.weight(.semibold))
        .foregroundStyle(.mutedForeground)
        .opacity(mark == .read ? 1 : 0)
        .accessibilityHidden(true)
    }
    .padding(.horizontal, 6)
    .padding(.vertical, 2)
    .background(
      mark == .readNow ? Color.vizHighlight.opacity(0.15) : .clear,
      in: .rect(cornerRadius: Radius.sm)
    )
    .accessibilityElement(children: .combine)
    .accessibilityValue(value(mark))
  }

  private func value(_ mark: ProgramInputMark) -> Text {
    switch mark {
    case .read:
      Text("Read", tableName: "ActivitiesCode", comment: "VoiceOver: the program read this line")
    case .readNow:
      Text(
        "Read on this step", tableName: "ActivitiesCode",
        comment: "VoiceOver: the trace's current line read this input line")
    case .unread:
      Text(verbatim: "")
    }
  }
}

/// A code runner's input, between its code and Run: what the program reads, one line each, which
/// the learner can change to see what the program does with it.
struct ProgramInputField: View {
  @Binding var text: String
  let isEditable: Bool
  /// Shown only while the input isn't the activity's; it keeps its room, so nothing moves.
  let canReset: Bool
  let isFocused: FocusState<Bool>.Binding
  let reset: () -> Void

  @Environment(\.colorSchemeContrast) private var contrast

  var body: some View {
    GroupBox {
      MultilineTextField(
        text: $text,
        label: Text(
          "Input", tableName: "ActivitiesCode", comment: "Label over the lines a program reads")
      )
      .focused(isFocused)
      .typeStyle(.code)
      .textInputAutocapitalization(.never)
      .autocorrectionDisabled()
      .environment(\.layoutDirection, .leftToRight)
      .disabled(!isEditable)
      .padding(.horizontal, 6)
      .padding(.vertical, 4)
      .background(isEditable ? Color.boxBackground : .clear, in: .rect(cornerRadius: Radius.sm))
      .overlay {
        if isEditable {
          RoundedRectangle(cornerRadius: Radius.sm)
            .strokeBorder(Color.vizAccent.opacity(contrast == .increased ? 1 : 0.4))
        }
      }
    } label: {
      // Reset hangs over the label's row rather than growing it, so the box's label sits where the
      // code box's does.
      ProgramInputLabel()
        .accessibilityHidden(true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay(alignment: .trailing) {
          Button(action: reset) {
            Label {
              Text("Reset input", tableName: "ActivitiesCode")
            } icon: {
              Image(systemName: "arrow.uturn.backward")
            }
          }
          .buttonStyle(.ghost.endsRow)
          .controlSize(.small)
          .opacity(canReset ? 1 : 0)
          .disabled(!canReset)
          .accessibilityHidden(!canReset)
        }
    }
  }
}
