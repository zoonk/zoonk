import SwiftUI

extension Components.Schemas.GoalStageRow {
  var isCurrent: Bool { state == .current || closer?.value1.state == .current }
  fileprivate var places: Int { closer == nil ? 1 : 2 }
}

/// Main's `foldFarPlaces`: a plan can have hundreds of stages, and seeing them all is seeing how much
/// is left, so the ones far past where the list opens wait behind one row.
private enum FarStages {
  /// Places past where the list opens that stay in sight, on more than one screen.
  static let shownAhead = 12
  /// Fewer than this aren't worth a press.
  static let leastFolded = 5

  static func start(in rows: [Components.Schemas.GoalStageRow], opening: Int?) -> Int {
    guard let opening else { return rows.count }
    var ahead = rows[opening].closer?.value1.state == .current ? -1 : 0
    var start = opening
    while start < rows.count, ahead < shownAhead {
      ahead += rows[start].places
      start += 1
    }
    let left = rows[start...].reduce(0) { $0 + $1.places }
    return left < leastFolded ? rows.count : start
  }
}

struct GoalStageList<Notes: View>: View {
  typealias Row = Components.Schemas.GoalStageRow
  let goalName: String
  let list: Components.Schemas.GoalStages
  let subjects: [SyllabusSubject]
  let examDate: GoalPlan.ExamDate?
  let openDate: () -> Void
  let open: (Row, Bool) -> Void
  @Binding var selected: String?
  @ViewBuilder let notes: () -> Notes
  @State private var showsFar = false
  @Environment(\.stacksContent) private var stacked
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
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
    let here = list.stages.first(where: \.isCurrent)?.number
    let opening = here.flatMap { here in visible.firstIndex { $0.number >= here } }
    let far = FarStages.start(in: visible, opening: opening)
    let opensAt = opening.map { visible[$0].id }
    ForEach(visible[..<far], id: \.id) { row in
      stage(row, first: visible.first?.id == row.id, here: here, opens: opensAt == row.id)
    }
    if far < visible.count {
      fold
      if showsFar {
        ForEach(visible[far...], id: \.id) { row in
          stage(row, first: false, here: here, opens: false)
        }
      }
    }
    Group {
      if let examDate {
        Button(action: openDate) {
          flag(
            reached: here == nil,
            date: examDate.label
              ?? Text(
                "Add exam date", tableName: "Plan",
                comment: "Opens the picker for a missing exam date"))
        }.buttonStyle(.plain)
      } else {
        flag(reached: here == nil, date: nil)
      }
    }
    .listRowSeparator(.hidden)
    .rowInsets(.all, 0)
    if opening == nil { notes() }
  }

  private func stage(_ row: Row, first: Bool, here: Int?, opens: Bool) -> some View {
    GoalStageListRow(
      row: row, first: first, current: here ?? .max, showSubject: selected == nil, open: open
    ) {
      if opens {
        VStack(alignment: .leading, spacing: 12) { notes() }
          .environment(\.isGridBlock, true)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding(.leading, size + 16)
          .background(alignment: .leading) {
            if !first || row.closer?.value1.state == .current {
              Rectangle().fill(Color.success).frame(width: 3).frame(width: size)
            }
          }
      }
    }
    .id(row.id)
    .listRowSeparator(.hidden)
    .rowInsets(.all, 0)
  }

  /// The stages far ahead, as the road's dots draw them. Their number stays out: it would say how
  /// much is left, never how far the learner has come.
  private var fold: some View {
    let words = Text(
      "More stages", tableName: "Plan",
      comment: "A row on the list of a plan's numbered stages: shows and hides the ones far ahead")
    return Button {
      withAnimation(reduceMotion ? nil : .default) { showsFar.toggle() }
    } label: {
      HStack(spacing: 16) {
        VStack(spacing: 6) {
          ForEach(0..<3, id: \.self) { _ in Circle().frame(width: 4, height: 4) }
        }
        .foregroundStyle(Color.studyTrack(contrast))
        .padding(.vertical, 8)
        .frame(width: size)
        .background(.boxBackground)
        .layoutPart(.mark)
        words
          .typeStyle(.rowTitle)
          .foregroundStyle(.mutedForeground)
          .multilineTextAlignment(.leading)
          .frame(maxWidth: .infinity, alignment: .leading)
          .layoutPart(.label, text: words)
        DisclosureChevron(foldIsOpen: showsFar)
      }
      .frame(minHeight: 56)
      .background(alignment: .leading) {
        Rectangle().fill(.surface3).frame(width: 3).frame(width: size)
      }
      .contentShape(.rect)
      .layoutRow(.stageList)
    }
    .buttonStyle(.plain)
    .accessibilityValue(
      showsFar
        ? Text("Expanded", tableName: "DesignSystem", comment: "VoiceOver: a fold that is open")
        : Text("Collapsed", tableName: "DesignSystem", comment: "VoiceOver: a fold that is closed")
    )
    .listRowSeparator(.hidden)
    .rowInsets(.all, 0)
  }

  /// The top bar already names the goal, so all its flag says is an exam's day.
  private func flag(reached: Bool, date: Text?) -> some View {
    HStack(spacing: 16) {
      Image(systemName: "flag")
        .typeStyle(.stepHeading)
        .frame(width: size, height: size)
        .background(.boxBackground, in: .circle)
        .layoutPart(.mark)
      if let date {
        date.typeStyle(.rowTitle).layoutPart(.label, text: date)
      }
    }
    .multilineTextAlignment(.leading)
    .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading)
    .background(alignment: .leading) {
      VStack(spacing: 0) {
        Rectangle().fill(reached ? Color.success : .surface3)
        Color.clear
      }.frame(width: 3).frame(width: size)
    }
    .contentShape(.rect)
    .layoutRow(.stageList)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(goalName))
    .accessibilityValue(date ?? Text(verbatim: ""))
  }
}

private struct GoalStageListRow<Notes: View>: View {
  typealias Row = Components.Schemas.GoalStageRow
  let row: Row
  let first: Bool
  let current: Int
  let showSubject: Bool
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
        mark: .init(
          id: .stage(row.number), title: row.title, done: row.state == .done,
          known: row.known == true),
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

  private func isAskedAhead(here: Bool, closer: Bool) -> Bool {
    row.askedOften == true && row.state != .done && !here && !closer
  }

  private var runMark: some View {
    let known = row.known == true
    let studied = row.state == .done && !known

    return VStack(spacing: 4) {
      Text(verbatim: String(row.number))
      if known {
        Image(systemName: "forward.fill").imageScale(.small)
      } else if studied {
        Image(systemName: "checkmark").imageScale(.small)
      } else {
        Capsule().fill(Color(.foreground).opacity(0.2)).frame(width: 3, height: 12)
      }
      Text(verbatim: String(row.lastNumber))
    }
    .typeStyle(.sectionTitle.monospacedDigit()).lineLimit(1).minimumScaleFactor(0.4)
    .padding(.vertical, 8).padding(.horizontal, 2)
    .frame(width: size).frame(minHeight: 72)
    .foregroundStyle(studied ? .boxBackground : known ? .mutedForeground : Color(.foreground))
    .background(studied ? Color.success : .boxBackground, in: .capsule)
    .overlay {
      if !studied {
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
    let askedAhead = isAskedAhead(here: here, closer: closer)
    let label = HStack(spacing: 16) {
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
        if stacked, askedAhead { FrequencyChip() }
      }.frame(maxWidth: .infinity, alignment: .leading)
      if closer {
        if mark.done {
          RowSymbol("checkmark").foregroundStyle(.success).frame(width: 32).layoutPart(
            .end, words: false)
        }
      } else {
        if !stacked, here { count }
        if !stacked, askedAhead { FrequencyChip() }
        if let picture = row.picture {
          LessonArt(url: picture.url, inColor: here || (mark.done && !mark.known), side: 32)
            .layoutPart(
              .end, words: false)
        } else if !stacked, here || askedAhead {
          // Main's empty slot: the count or chip lines up with those beside a picture.
          Color.clear.frame(width: 32, height: 32)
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

    return Group {
      if mark.actionable {
        Button {
          open(row, closer)
        } label: {
          label
        }
        .buttonStyle(.plain)
      } else {
        label.accessibilityElement(children: .ignore)
      }
    }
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
    if isAskedAhead(here: here, closer: closer) {
      return Text("Asked a lot", tableName: "Plan", comment: "A topic past exams asked often")
    }
    if mark.known { return Text(.passedOver) }
    return mark.done ? Text("Done", tableName: "Plan") : Text(verbatim: "")
  }
}
