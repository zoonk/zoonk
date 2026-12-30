import SwiftUI

extension Components.Schemas.GoalStageRow {
  var isCurrent: Bool { state == .current || closer?.value1.state == .current }
}

struct GoalStageList<Notes: View>: View {
  typealias Row = Components.Schemas.GoalStageRow
  let goalName: String
  let list: Components.Schemas.GoalStages
  let subjects: [SyllabusSubject]
  let paused: Bool
  let examDate: GoalPlan.ExamDate?
  let openDate: () -> Void
  let open: (Row, Bool) -> Void
  @Binding var selected: String?
  @ViewBuilder let notes: () -> Notes
  @Environment(\.stacksContent) private var stacked
  private var size: CGFloat { stacked ? 48 : 36 }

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
            Text(verbatim: goalProgressPercent(subject.progress.value)).monospacedDigit()
              .fixedSize()
          }
        } else {
          Text("All", tableName: "Plan", comment: "[stages-filter] All exam subjects")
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
    let visible = rows
    let current = list.stages.first(where: \.isCurrent)
    let opening = current.flatMap { here in visible.first { $0.number >= here.number } }
    ForEach(visible, id: \.id) { row in
      GoalStageListRow(
        row: row, first: visible.first?.id == row.id, current: current?.number ?? .max,
        showSubject: selected == nil, paused: paused, open: open
      ) {
        if opening?.id == row.id {
          VStack(alignment: .leading, spacing: 12) { notes() }
            .environment(\.isGridBlock, true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.leading, size + 16)
            .background(alignment: .leading) {
              if visible.first?.id != row.id || row.closer?.value1.state == .current {
                Rectangle().fill(Color.success).frame(width: 3).frame(width: size)
              }
            }
        }
      }
      .id(row.id)
      .listRowSeparator(.hidden)
      .rowInsets(.all, 0)
    }
    if selected == nil {
      Group {
        if let examDate {
          Button(action: openDate) {
            flag(
              reached: current == nil,
              date: examDate.label
                ?? Text(
                  "Add exam date", tableName: "Plan",
                  comment: "Opens the picker for a missing exam date"))
          }.buttonStyle(.plain)
        } else {
          flag(reached: current == nil, date: nil)
        }
      }
      .listRowSeparator(.hidden)
      .rowInsets(.all, 0)
    }
    if opening == nil { notes() }
  }

  private func flag(reached: Bool, date: Text?) -> some View {
    HStack(spacing: 16) {
      Image(systemName: "flag")
        .typeStyle(.stepHeading)
        .frame(width: size, height: size)
        .background(.boxBackground, in: .circle)
        .layoutPart(.mark)
      AccessibilityStack(spacing: 6) {
        Text(goalName).typeStyle(.rowTitle).layoutPart(.label, text: Text(goalName))
          .frame(maxWidth: .infinity, alignment: .leading)
        if let date {
          date.typeStyle(.note).foregroundStyle(.mutedForeground).layoutPart(.value, text: date)
        }
      }
    }
    .multilineTextAlignment(.leading)
    .frame(minHeight: 56)
    .background(alignment: .leading) {
      VStack(spacing: 0) {
        Rectangle().fill(reached ? Color.success : .surface3)
        Color.clear
      }.frame(width: 3).frame(width: size)
    }
    .contentShape(.rect)
    .layoutRow(.stageList)
    .accessibilityElement(children: .combine)
  }
}

private struct GoalStageListRow<Notes: View>: View {
  typealias Row = Components.Schemas.GoalStageRow
  let row: Row
  let first: Bool
  let current: Int
  let showSubject: Bool
  let paused: Bool
  let open: (Row, Bool) -> Void
  @ViewBuilder let notes: () -> Notes
  @Environment(\.stacksContent) private var stacked
  @Environment(\.colorSchemeContrast) private var contrast
  private var size: CGFloat { stacked ? 48 : 36 }
  private var isRun: Bool { row.lastNumber > row.number }

  var body: some View {
    VStack(spacing: 0) {
      if row.closer?.value1.state != .current { notes() }
      button(
        mark: .init(id: .stage(row.number), title: row.title, done: row.state == .done),
        here: row.state == .current, title: row.title, closer: false)
      if let end = row.closer?.value1 {
        if end.state == .current { notes() }
        let call = end.kind == .call
        button(
          mark: .init(
            id: .closer(row.number), title: "", call: call, done: end.state == .done,
            actionable: call ? end.state == .current : end.challenge != nil),
          here: end.state == .current,
          title: call ? LearnKind.conversation.name : GoalStop.Kind.trickster.name, closer: true)
      }
    }
  }

  private var progress: Text {
    Text("\(row.lessonsDone) of \(row.lessonsTotal)", tableName: "DesignSystem")
  }

  private var count: some View {
    progress.typeStyle(.data).foregroundStyle(.mutedForeground).fixedSize().layoutPart(
      .value, text: progress)
  }

  private var runMark: some View {
    VStack(spacing: 4) {
      Text(verbatim: String(row.number))
      if row.state == .done {
        Image(systemName: "checkmark").imageScale(.small)
      } else {
        Capsule().fill(Color(.foreground).opacity(0.2)).frame(width: 3, height: 12)
      }
      Text(verbatim: String(row.lastNumber))
    }
    .typeStyle(.sectionTitle.monospacedDigit()).lineLimit(1).minimumScaleFactor(0.4)
    .padding(.vertical, 8).padding(.horizontal, 2)
    .frame(width: size).frame(minHeight: 72)
    .foregroundStyle(row.state == .done ? .boxBackground : Color(.foreground))
    .background(row.state == .done ? Color.success : .boxBackground, in: .capsule)
    .overlay {
      if row.state != .done {
        Capsule().strokeBorder(Color(.foreground).opacity(contrast == .increased ? 1 : 0.3))
      }
    }
  }

  private func name(_ mark: StudyRoad.Mark) -> String {
    guard isRun, case .stage = mark.id else { return mark.name }
    return PlanStage.names(first: row.number, last: row.lastNumber) + ", " + row.title
  }

  private func button(mark: StudyRoad.Mark, here: Bool, title: String, closer: Bool) -> some View {
    let style = here ? TypeStyle.snugReading.weight(.semibold) : .rowTitle
    let reached = row.number < current || (row.number == current && (!closer || here))
    return Button {
      open(row, closer)
    } label: {
      HStack(spacing: 16) {
        Group {
          if !closer && isRun {
            runMark
          } else {
            RoadMark(
              mark: mark, side: here ? size : size + 8, here: here, selected: false,
              done: !closer && mark.done
            )
            .frame(width: size, height: size)
          }
        }
        .layoutPart(.mark)
        .accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 2) {
          Text(withSigns: title)
            .typeStyle(style)
            .layoutPart(.label, text: Text(withSigns: title))
            .multilineTextAlignment(.leading)
            .wholeWords(title, in: style)
            .fixedSize(horizontal: false, vertical: true)
          if stacked, here, !closer { count }
          if !closer, showSubject, let subject = row.subject {
            Text(subject).typeStyle(.meta).foregroundStyle(.mutedForeground).wholeWords(
              subject, in: .meta
            ).fixedSize(horizontal: false, vertical: true).layoutPart(.note, text: Text(subject))
          }
        }.frame(maxWidth: .infinity, alignment: .leading)
        if closer {
          if mark.done {
            RowSymbol("checkmark").foregroundStyle(.success).frame(width: 32).layoutPart(
              .end, words: false)
          }
        } else {
          if !stacked, here { count }
          if let picture = row.picture {
            LessonArt(url: picture.url, inColor: mark.done || here, side: 32).layoutPart(
              .end, words: false)
          }
        }
      }
      .padding(.vertical, isRun && !closer ? 10 : 6)
      .frame(minHeight: 56)
      .background(alignment: .leading) {
        VStack(spacing: 0) {
          Rectangle().fill(first && !closer ? Color.clear : reached ? .success : .surface3)
          Rectangle().fill(reached && !here ? Color.success : .surface3)
        }.frame(width: 3).frame(width: size).accessibilityHidden(true)
      }
      .background {
        if here {
          RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)
            .fill(Color.success.opacity(0.08)).padding(.horizontal, -8)
        }
      }
      .layoutRow(.stageList)
      .layoutCurrentRow(here)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .disabled(paused || !mark.actionable)
    .accessibilityLabel(Text(verbatim: name(mark)))
    .accessibilityValue(value(mark, here: here, closer: closer))
  }

  private func value(_ mark: StudyRoad.Mark, here: Bool, closer: Bool) -> Text {
    if here {
      let current = Text("You are here", tableName: "Plan")
      return closer
        ? current
        : Text(
          "\(current), \(progress)", tableName: "Plan",
          comment: "Spoken current stage and its lesson count")
    }
    return mark.done ? Text("Done", tableName: "Plan") : Text(verbatim: "")
  }
}
