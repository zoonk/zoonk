import SwiftUI

/// Main's `MockIntro`: a scheduled mock's day as a leaf beside how far off it is, its title, its
/// size drawn as a bar with what it covers, a way to change its date, and the rule to keep in mind
/// once it can start.
struct MockIntro: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.stacksContent) private var isStacked
  @State private var showsParts = false

  let challenge: Components.Schemas.Challenge
  let title: String
  var isBusy = false

  var body: some View {
    VStack(alignment: .leading, spacing: 32) {
      when

      Text(title)
        .typeStyle(.pageTitle)
        .accessibilityAddTraits(.isHeader)
        .heroTitle()

      VStack(spacing: 0) {
        shapeRow

        if isMovable {
          Divider()

          Button {
            router.present(.mockSchedule(planItemId: challenge.planItemId, today: challenge.today))
          } label: {
            ListRow(
              Text("Change date", tableName: "Practice", comment: "Opens a mock's date sheet")
            ) {
              RowSymbol("calendar.badge.clock")
            }
            .padding(.vertical, 12)
            .contentShape(.rect)
          }
          .buttonStyle(.plain)
          .disabled(isBusy)
        }
      }

      rule
    }
  }

  private var isOpen: Bool { challenge.status == .ready || challenge.status == .started }

  private var isMovable: Bool {
    challenge.access != .plusRequired && challenge.date != nil
      && [.ready, .upcoming, .waiting].contains(challenge.status)
  }

  private var askedWritten: [Components.Schemas.MockWrittenPart] {
    challenge.written.filter(\.asked)
  }

  @ViewBuilder
  private var when: some View {
    if let date = challenge.date, challenge.status != .done {
      let days = max(0, PlanDate.days(from: challenge.today, to: date))
      let time = challenge.startTime.flatMap(clockTime)

      HStack(spacing: 24) {
        DateLeaf(isoDate: date, size: .page, soon: days <= 1)

        VStack(alignment: .leading, spacing: 8) {
          if days <= 1 {
            Group {
              if days == 1 {
                Text("Tomorrow", tableName: "Practice", comment: "A mock exam's day is tomorrow")
              } else {
                Text("Today", tableName: "Practice", comment: "A mock exam's day is today")
              }
            }
            .typeStyle(.momentReadout)
            .foregroundStyle(Color(.foreground))
          } else {
            BigQuantity(
              String(
                localized: "\(days) days", table: "Practice", locale: .appLanguage,
                comment: "How far off a mock exam is, large, as in “26 days”."),
              style: .momentReadout)
          }

          if let time {
            Group {
              if isOpen {
                Text(verbatim: time)
              } else {
                Text(
                  "Opens \(time)", tableName: "Practice",
                  comment: "When a scheduled mock exam opens, as in “Opens 1:30 PM”.")
              }
            }
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
          }
        }
      }
      .accessibilityElement(children: .combine)
    }
  }

  @ViewBuilder
  private var shapeRow: some View {
    if challenge.sections.count + askedWritten.count <= 1 {
      shapeRowBody
    } else {
      Button {
        showsParts = true
      } label: {
        shapeRowBody
          .disclosureChevron()
      }
      .buttonStyle(.plain)
      .sheet(isPresented: $showsParts) {
        DetailsSheet(title: Text(shapeName)) {
          Section {
            parts
          }
        }
      }
    }
  }

  /// At accessibility sizes the size's figures go under the bar instead of beside it.
  private var shapeRowBody: some View {
    HStack(alignment: .top, spacing: 12) {
      RowSymbol("timer")
        .foregroundStyle(Color.warning)

      VStack(alignment: .leading, spacing: 10) {
        FlowLayout(spacing: 10, rowSpacing: 6) {
          Text(shapeName)
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))

          shapeMarks
        }

        if let minutes = challenge.minutes {
          DurationBar(
            minutes: minutes, longest: challenge.fullLength ? minutes : minutes * 2, strong: true)
        }

        if isStacked {
          shapeFacts(alignment: .leading)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      if !isStacked {
        shapeFacts(alignment: .trailing)
      }
    }
    .padding(.vertical, 12)
    .accessibilityElement(children: .combine)
  }

  private func shapeFacts(alignment: HorizontalAlignment) -> some View {
    VStack(alignment: alignment, spacing: 6) {
      if let questions = challenge.questions, questions > 0 {
        Text(
          "\(questions) questions", tableName: "Practice",
          comment: "How many questions a test asks."
        )
      }

      if let minutes = challenge.minutes {
        Text(verbatim: studyDuration(minutes: minutes))
      }
    }
    .typeStyle(.data)
    .foregroundStyle(.mutedForeground)
  }

  /// A day's name would list parts it may not ask, so only a one-subject mock is named.
  private var shapeName: String {
    let oneSubject =
      challenge.sections.count == 1 && challenge.written.isEmpty
      && !challenge.leftOut.contains { $0.part == .writtenInFull }

    if oneSubject, let name = challenge.sections.first?.name {
      return name
    }

    return challenge.fullLength
      ? String(localized: "Full length", table: "Practice", comment: "A mock as long as the exam")
      : String(
        localized: "Half length", table: "Practice", comment: "A mock half the exam's length")
  }

  @ViewBuilder
  private var shapeMarks: some View {
    let areas = challenge.sections.compactMap { section in
      section.name.map { (name: $0, color: ExamAreaColor(key: section.colorKey?.value1.rawValue)) }
    }
    let written = askedWritten

    if areas.count > 1 || !written.isEmpty {
      HStack(spacing: 6) {
        if areas.count > 1 {
          ForEach(areas, id: \.name) { area in
            AreaDot(color: area.color)
          }
        }

        if !written.isEmpty {
          Image(systemName: "pencil.line")
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text((areas.map(\.name) + written.map(\.name)).formatted(.list(type: .and))))
    }
  }

  /// Each part in the sheet: a section's questions and time, a written part's tasks.
  @ViewBuilder
  private var parts: some View {
    ForEach(challenge.sections, id: \.index) { section in
      ListRow(
        section.name.map { Text($0) }
          ?? Text("Questions", tableName: "Practice", comment: "A mock's unnamed part"),
        description: section.tools.map { Text($0) }
      ) {
        EmptyView()
      } trailing: {
        Text(
          "\(section.questions) questions\u{00A0}· \(studyDuration(minutes: section.minutes))",
          tableName: "Practice",
          comment: "A mock part's size: its questions, then its time, as in “45 questions · 1 hr”.")
      }
    }

    ForEach(askedWritten, id: \.name) { part in
      ListRow(
        Text(part.name),
        description: Text(
          verbatim: part.tasks.map { task in
            task.count.map { "\($0) × \(task.description)" } ?? task.description
          }.joinedFacts())
      ) {
        EmptyView()
      } trailing: {
        if let minutes = part.minutes {
          Text(verbatim: studyDuration(minutes: minutes))
        }
      }
    }
  }

  @ViewBuilder
  private var rule: some View {
    if challenge.netScored {
      Label {
        Text(penaltyRule)
      } icon: {
        Image(systemName: "scalemass")
      }
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    } else if isOpen {
      Label {
        Text("You see your result at the end.", tableName: "Practice")
      } icon: {
        Image(systemName: "eye.slash")
      }
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
  }

  private var penaltyRule: String {
    let penalty = challenge.wrongPenalty

    if penalty == 1 {
      return String(
        localized:
          "A wrong answer cancels a right one, so leave a statement blank when you're not sure.",
        table: "Practice")
    }

    let share = penalty.formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))
    let breakEven = (penalty / (1 + penalty)).formatted(
      .percent.precision(.fractionLength(0)).locale(.appLanguage))

    return String(
      localized:
        "A wrong answer costs \(share) of a right one, so leave a question blank when you're less than \(breakEven) sure.",
      table: "Practice", comment: "The arguments are percentages, like “25%”.")
  }

  private func clockTime(_ text: String) -> String? {
    examTimeOfDay(text)
  }
}
