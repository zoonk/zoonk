import SwiftUI

struct GoalStageList: View {
  typealias Row = Components.Schemas.GoalStageRow
  let list: Components.Schemas.GoalStages
  let subjects: [SyllabusSubject]
  let paused: Bool
  let open: (Row, Bool) -> Void
  @Binding var selected: String?

  private var rows: [Row] {
    guard let selected else { return list.stages }
    return list.stages.filter { $0.subject == selected }
  }

  var body: some View {
    if !list.subjects.isEmpty {
      FilterChips(
        groups: list.subjects.map(\.name), selection: $selected,
        name: Text("Subjects", tableName: "Plan")
      ) { name in
        if let name, let subject = list.subjects.first(where: { $0.name == name }) {
          AccessibilityStack(spacing: 4) {
            Text(name).lineLimit(1).minimumScaleFactor(0.5)
            Text(subject.progress.value, format: .share()).monospacedDigit().fixedSize()
          }
        } else {
          Text("All", tableName: "Plan", comment: "All exam subjects")
        }
      }
      .listRowSeparator(.hidden)
      if let selected,
        let subject = subjects.first(where: { $0.name == selected || $0.shortName == selected })
      {
        PageLink(route: .subject(subjectKey: subject.key)) {
          ListRow(Text(subject.name)) { RowSymbol("graduationcap") }
        }
      }
    }
    ForEach(rows, id: \.id) { row in
      GoalStageListRow(row: row, showSubject: selected == nil, paused: paused, open: open)
        .listRowSeparator(.hidden)
        .rowInsets(.all, 0)
        .id(row.id)
    }
  }
}

private struct GoalStageListRow: View {
  let row: GoalStageList.Row
  let showSubject: Bool
  let paused: Bool
  let open: (GoalStageList.Row, Bool) -> Void
  @Environment(\.stacksContent) private var stacked
  private var size: CGFloat { stacked ? 48 : 40 }

  var body: some View {
    VStack(spacing: 0) {
      button(
        mark: .init(id: .stage(row.number), title: row.title, done: row.state == .done),
        here: row.state == .current, title: row.title, closer: false)
      if let end = row.closer?.value1 {
        let call = end.kind == .call
        button(
          mark: .init(id: .closer(row.number), title: "", call: call, done: end.state == .done),
          here: end.state == .current,
          title: call ? LearnKind.conversation.name : GoalStop.Kind.trickster.name, closer: true)
      }
    }
  }

  @ViewBuilder private func progress(here: Bool) -> some View {
    if row.lastNumber != row.number {
      Text(verbatim: "\(row.number)–\(row.lastNumber)").typeStyle(.data)
    } else if here {
      Text("\(row.lessonsDone) of \(row.lessonsTotal)", tableName: "DesignSystem")
        .typeStyle(.data).foregroundStyle(.mutedForeground)
    }
  }

  private func button(mark: StudyRoad.Mark, here: Bool, title: String, closer: Bool) -> some View {
    Button {
      open(row, closer)
    } label: {
      HStack(spacing: 12) {
        RoadMark(mark: mark, side: size, here: here, selected: false, done: mark.done)
          .frame(width: size, height: size)
          .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
          Text(withSigns: title)
            .typeStyle(.rowTitle)
            .multilineTextAlignment(.leading)
            .wholeWords(title, in: .rowTitle)
            .fixedSize(horizontal: false, vertical: true)
          if stacked, !closer { progress(here: here) }
          if !closer, showSubject, let subject = row.subject {
            Text(subject).typeStyle(.meta).foregroundStyle(.mutedForeground).wholeWords(
              subject, in: .meta
            ).fixedSize(horizontal: false, vertical: true)
          }
        }.frame(maxWidth: .infinity, alignment: .leading)
        if closer {
          if mark.done {
            RowSymbol("checkmark").foregroundStyle(.success)
          }
        } else {
          if !stacked { progress(here: here) }
          if let picture = row.picture {
            LessonArt(url: picture.url, inColor: mark.done || here, side: 32)
          }
        }
      }
      .padding(.vertical, 6)
      .background(alignment: .leading) {
        VStack(spacing: 0) {
          Rectangle().fill(mark.done || here ? Color.success : Color.border)
          Rectangle().fill(mark.done ? Color.success : Color.border)
        }.frame(width: 2).frame(width: size).accessibilityHidden(true)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(paused)
    .accessibilityLabel(Text(verbatim: mark.name))
    .accessibilityValue(
      mark.done
        ? Text("Done", tableName: "Plan")
        : here ? Text("Up next", tableName: "Session") : Text(verbatim: ""))
  }
}
