import SwiftUI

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
      mark == .readNow ? Color.vizHighlightSoft : .clear,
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
  let reservesMarks: Bool
  let readLines: Int?
  let lineCount: Int
  let focusedLine: Int?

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
      .background(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(Array(text.components(separatedBy: "\n").enumerated()), id: \.offset) {
            index, line in
            Text(verbatim: line.isEmpty ? " " : line)
              .typeStyle(.code)
              .hidden()
              .frame(maxWidth: .infinity, alignment: .leading)
              .codeFocus(focusedLine == index + 1)
              .overlay(alignment: .topTrailing) {
                if let readLines, index < lineCount {
                  Image(systemName: index < readLines ? "checkmark" : "circle")
                    .typeStyle(.meta.weight(.medium))
                    .foregroundStyle(index < readLines ? Color.successText : .mutedForeground)
                    .frame(width: 16)
                    .offset(x: 30, y: 3)
                    .accessibilityLabel(
                      index < readLines
                        ? Text(
                          "Read", tableName: "ActivitiesCode",
                          comment: "VoiceOver: the program read this line")
                        : Text(
                          "Line \(index + 1) not read", tableName: "ActivitiesCode",
                          comment: "VoiceOver: the program did not read this input line"))
                }
              }
          }
        }
        .environment(\.layoutDirection, .leftToRight)
        .allowsHitTesting(false)
      }
      .accessibilityHint(
        Text(
          "Input, \(readLines ?? 0) of \(lineCount) lines read", tableName: "ActivitiesCode",
          comment: "VoiceOver: a trace's input box and how many of its lines the program has read"),
        isEnabled: readLines != nil
      )
      .padding(.horizontal, 6)
      .padding(.vertical, 8)
      .background(isEditable ? Color.boxBackground : .clear, in: .rect(cornerRadius: Radius.sm))
      .overlay {
        if isEditable {
          RoundedRectangle(cornerRadius: Radius.sm)
            .strokeBorder(Color.vizAccent.opacity(contrast == .increased ? 1 : 0.4))
        }
      }
      .padding(.trailing, reservesMarks ? 24 : 0)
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
