import SwiftUI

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
      Text(
        "Read", tableName: "ActivitiesCode",
        comment: "[line-was-read] VoiceOver: the program read this line")
    case .readNow:
      Text(
        "Read on this step", tableName: "ActivitiesCode",
        comment: "VoiceOver: the trace's current line read this input line")
    case .unread:
      Text(verbatim: "")
    }
  }
}

/// What somebody using the program types: it's part of the case, so nothing here changes it.
struct ProgramInputBox: View {
  let lines: [String]

  var body: some View {
    GroupBox {
      VStack(alignment: .leading, spacing: 2) {
        ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
          ProgramInputLine(text: line)
            .typeStyle(.code)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    } label: {
      ProgramInputLabel()
    }
    .accessibilityElement(children: .combine)
  }
}
