import SwiftUI

struct OutputComparison: View {
  let expected: String?
  let run: CodeProgramRun?
  let isOwnInput: Bool
  let isStale: Bool
  let focusedRow: Int?
  let revealed: Bool
  let showsSolution: Bool
  let status: String?

  var body: some View {
    let compare = expected != nil && !isOwnInput && !isStale && !showsSolution && run?.stop == .done
    let rows = CodeOutputRow.compare(expected: expected ?? "", output: compare ? run?.output : nil)
    VStack(alignment: .leading, spacing: 0) {
      Group {
        if expected == nil {
          Text("Output", tableName: "ActivitiesCode")
        } else {
          Text("Expected", tableName: "ActivitiesCode")
        }
      }
      .typeStyle(.meta.weight(.medium))
      .foregroundStyle(.mutedForeground)
      .padding(.horizontal, 12)
      .padding(.vertical, 6)
      RowDivider()
      ZStack(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: 0) {
          ForEach(rows) { row in
            if row.id > 1 { RowDivider() }
            comparison(row)
          }
          if !showsSolution {
            if let run, !CodeOutputRow.isBlank(run.output) {
              if !compare {
                if expected != nil {
                  RowDivider()
                  Text("Output", tableName: "ActivitiesCode")
                    .typeStyle(.meta).foregroundStyle(.mutedForeground)
                }
                let text = run.output
                ProgramOutputText(
                  text: text.last?.isNewline == true ? String(text.dropLast()) : text
                )
                .padding(.vertical, 6)
              }
            } else {
              Group {
                if run == nil {
                  Text("Run the code to see it", tableName: "ActivitiesCode")
                } else {
                  Text("Nothing printed", tableName: "ActivitiesCode")
                }
              }
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
              .padding(.vertical, 6)
              .opacity(run == nil && revealed ? 0 : 1)
              .accessibilityHidden(run == nil && revealed)
            }
          }
        }
        .opacity(status != nil ? 0 : !showsSolution && isStale && run != nil ? 0.6 : 1)
        .accessibilityHidden(status != nil)

        if let status {
          Text(verbatim: status).typeStyle(.note).foregroundStyle(.mutedForeground)
            .padding(.vertical, 6)
        }
      }
      .padding(.horizontal, 12)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .activityBox()
  }

  private func comparison(_ row: CodeOutputRow) -> some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        ProgramOutputText(
          text: row.expected ?? "—", underlineScalars: row.expectedRange
        )
        .foregroundStyle(row.expected == nil ? Color.mutedForeground : Color(.foreground))
        if row.matches == true {
          Image(systemName: "checkmark")
            .typeStyle(.meta.weight(.semibold))
            .foregroundStyle(.successText)
            .accessibilityLabel(
              Text(
                "Matches", tableName: "ActivitiesCode",
                comment: "The printed line matches the expected line"))
        }
      }
      .accessibilityElement(children: .combine)

      if row.matches == false {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
          ProgramOutputText(text: row.printed ?? "—", underlineScalars: row.printedRange)
            .foregroundStyle(row.printed == nil ? Color.mutedForeground : .destructiveText)
          Image(systemName: "xmark")
            .typeStyle(.meta.weight(.semibold))
            .foregroundStyle(.destructiveText)
            .accessibilityLabel(
              Text(
                "Doesn’t match", tableName: "ActivitiesCode",
                comment: "The printed line differs from the expected line"))
        }
        .accessibilityElement(children: .combine)
      }
    }
    .padding(.vertical, 3)
    .codeFocus(focusedRow == row.id)
  }
}

extension View {
  func codeFocus(_ active: Bool) -> some View {
    padding(.horizontal, 6)
      .background(active ? Color.vizHighlightSoft : .clear, in: .rect(cornerRadius: Radius.sm))
      .overlay(alignment: .leading) {
        if active { Rectangle().fill(.vizHighlight).frame(width: 3) }
      }
      .padding(.horizontal, -6)
  }
}
