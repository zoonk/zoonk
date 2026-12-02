import SwiftUI

extension FocusTest.Subject {
  /// Main's `subjectName`: the short name where the exam has one.
  var rowName: String { shortName ?? name }
}

/// Main's `FocusSubjects`: the subjects to give more time, each on an amber row with a crosshair and
/// how its answers went.
struct FocusSubjectRows: View {
  let rows: [FocusTest.Row]
  let subjects: [FocusTest.Subject]

  var body: some View {
    Section {
      ForEach(rows) { row in
        let subject = subjects.first { $0.key == row.subject.key }

        MarkedRow(alignment: .center, stackedSpacing: 8, endWraps: true) {
          RowSymbol("scope")
            .foregroundStyle(Color.warning)
        } content: {
          Text(subject?.rowName ?? row.subject.shortName ?? row.subject.name)
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))
        } end: {
          if let subject {
            FocusSubjectResult(subject: subject)
          }
        }
        .frame(minHeight: 40)
        .padding(.vertical, 4)
        .background {
          // Around the row's words, not its cell: on a lone page the cell ends where they do.
          RoundedRectangle(cornerRadius: 16, style: .continuous)
            .fill(Color.warning.opacity(0.1))
            .padding(.horizontal, -10)
            .padding(.vertical, -4)
        }
        .accessibilityElement(children: .combine)
        .listRowSeparator(.hidden)
        .listRowBackground(Color.clear)
      }
    }
  }
}

/// Main's `OtherSubjects`: every other subject with its dot, or a pen for a part the test can't
/// ask, and how its answers went.
struct FocusOtherSubjects: View {
  let focusKeys: [String]
  let subjects: [FocusTest.Subject]

  var body: some View {
    let others = subjects.filter { !focusKeys.contains($0.key) }

    if !others.isEmpty {
      let hues = ExamAreas.subjects(subjects.map(\.rowName))

      Section {
        ForEach(others) { subject in
          let unchecked = subject.state == .notChecked

          MarkedRow(alignment: .center, stackedSpacing: 8, endWraps: true) {
            if unchecked {
              RowSymbol("pencil.line")
                .foregroundStyle(.mutedForeground)
            } else {
              AreaDot(subject: hues[subject.rowName] ?? nil)
                .frame(width: MarkColumnMetrics.width)
            }
          } content: {
            Text(subject.rowName)
              .typeStyle(.rowTitle)
              .foregroundStyle(unchecked ? .mutedForeground : Color(.foreground))
          } end: {
            FocusSubjectResult(subject: subject)
          }
          .accessibilityElement(children: .combine)
        }
      } header: {
        SectionTitle(
          focusKeys.isEmpty
            ? Text(
              "Subjects", tableName: "FocusTest", comment: "Title of the Focus test's subject list")
            : Text(
              "Other subjects", tableName: "FocusTest",
              comment: "Over the Focus test's subjects that aren't in the focus"))
      }
    }
  }
}

/// A subject's answers as cells (right, wrong, not known yet) and "1 of 4"; VoiceOver hears the
/// state in words.
private struct FocusSubjectResult: View {
  let subject: FocusTest.Subject

  var body: some View {
    switch subject.state {
    case .notChecked:
      Text(
        "not in this test", tableName: "FocusTest", comment: "A part the Focus test can't ask about"
      )
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
      .accessibilityLabel(Text(FocusTestCopy.state(of: subject) ?? ""))
    case .notAsked:
      EmptyView()
    case .answered:
      let chosen = subject.asked - subject.dontKnow

      HStack(spacing: 12) {
        AnswerCells(right: subject.right, wrong: chosen - subject.right, unknown: subject.dontKnow)

        Group {
          if chosen > 0 {
            Text(
              "\(subject.right) of \(chosen)", tableName: "FocusTest",
              comment: "A subject's right answers of those chosen, as in “1 of 4”.")
          } else {
            Text(verbatim: "–")
          }
        }
        .typeStyle(.data)
        .foregroundStyle(Color(.foreground))
        .fixedSize()
        .frame(minWidth: 44, alignment: .trailing)
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(FocusTestCopy.state(of: subject) ?? ""))
    }
  }
}

private struct AnswerCells: View {
  let right: Int
  let wrong: Int
  let unknown: Int

  @Environment(\.colorScheme) private var colorScheme

  var body: some View {
    // Main's "not known yet" cell: faint in light, stronger in dark to read on the darker page.
    let unknownTone = Color.mutedForeground.opacity(colorScheme == .dark ? 0.55 : 0.3)
    let tones =
      Array(repeating: Color.success, count: max(right, 0))
      + Array(repeating: Color.destructive, count: max(wrong, 0))
      + Array(repeating: unknownTone, count: max(unknown, 0))

    FlowLayout(spacing: 4, rowAlignment: .trailing, rowSpacing: 4) {
      ForEach(Array(tones.enumerated()), id: \.offset) { _, tone in
        RoundedRectangle(cornerRadius: 3)
          .fill(tone)
          .frame(width: 12, height: 12)
      }
    }
    .frame(maxWidth: 112, alignment: .trailing)
    .accessibilityHidden(true)
  }
}
