import SwiftUI

/// Main's `ExamMomentView`: the day before the exam, its day and "How did it go?", for Today.
struct ExamMoment: Hashable, OmittableAPIContent, Sendable {
  enum Stage: String, Decodable, Sendable {
    case dayBefore
    case examDay
    case afterExam
  }

  var checklist: [ExamView.ChecklistItem]
  var day: ExamView.Day?
  var sessionsDone: Int
  var examName: String
  var mocksTaken: Int
  var stage: Stage
  var tools: [String]
}

/// Main's `ExamChecklist` on the Exam screen: what to bring, then the tools the exam allows.
struct ExamChecklistSection: View {
  let items: [ExamView.ChecklistItem]
  let tools: [String]
  /// Main's checklist saves nothing: a calm reminder, kept above the panes while the learner stays.
  @Binding var checked: Set<ExamView.ChecklistItem>

  var body: some View {
    if !items.isEmpty {
      Section {
        ExamChecklistRows(items: items, checked: $checked)
      } footer: {
        SectionFooter {
          ExamToolsLine(tools: tools)
        }
      }
    }
  }
}

/// Under the checklist, the tools the exam allows.
struct ExamToolsLine: View {
  let tools: [String]

  var body: some View {
    if !tools.isEmpty {
      Text(
        "What you may use: \(tools.formatted(.list(type: .and)))", tableName: "Exam",
        comment: "The tools the exam allows")
    }
  }
}

/// The exam day's checklist, its tally then one row an item, ticked in place.
struct ExamChecklistRows: View {
  let items: [ExamView.ChecklistItem]
  @Binding var checked: Set<ExamView.ChecklistItem>

  var body: some View {
    if !items.isEmpty {
      LabeledContent {
        Text(tally)
          .monospacedDigit()
      } label: {
        Text("For exam day", tableName: "Exam", comment: "Title of the exam day's checklist")
      }
      .typeStyle(.body)
      .announcesStatus(tally)
    }

    ForEach(items, id: \.self) { item in
      let isDone = checked.contains(item)

      Button {
        if isDone {
          checked.remove(item)
        } else {
          checked.insert(item)
        }
      } label: {
        Label {
          Text(item.label)
        } icon: {
          Image(systemName: isDone ? "checkmark.circle.fill" : "circle")
            .foregroundStyle(isDone ? AnyShapeStyle(.success) : AnyShapeStyle(.mutedForeground))
        }
      }
      .tint(.primary)
      .accessibilityAddTraits(isDone ? .isSelected : [])
    }
  }

  private var tally: String {
    String(
      localized: "\(checked.intersection(items).count) of \(items.count)",
      table: "Exam", locale: .appLanguage, comment: "Checklist items ticked off of all of them")
  }
}

extension ExamMoment {
  /// The exam's date and start time, until it's over.
  var dayFacts: [FactSegments.Fact]? {
    guard stage != .afterExam, let day, studyDate(day.date) != nil else {
      return nil
    }

    var facts = [
      FactSegments.Fact(
        text: PlanDate.format(day.date, .sentence, today: PlanDate.today(), weekday: true),
        compact: PlanDate.format(day.date, .sentence, today: PlanDate.today(), weekday: false))
    ]
    if let time = day.startTime.flatMap(examTimeOfDay) { facts.append(.init(text: time)) }
    return facts
  }

  var icon: String {
    switch stage {
    case .afterExam: "questionmark.bubble"
    case .dayBefore: "moon"
    case .examDay: "calendar"
    }
  }

  struct Words {
    let title: String
    var body: String?
  }

  var words: Words {
    switch stage {
    case .dayBefore:
      Words(
        title: String(
          localized: "\(examName) is tomorrow", table: "Exam", comment: "The day before"),
        body: work)
    case .examDay:
      Words(
        title: String(localized: "\(examName) is today", table: "Exam", comment: "Exam day"),
        body: work)
    case .afterExam:
      Words(
        title: String(
          localized: "How did it go?", table: "Exam",
          comment: "Asks how the exam went, once it's over"),
        body: String(
          localized: "Add your official result when it comes out.", table: "Exam",
          comment: "Asks for the official result once the exam is over"))
    }
  }

  /// Today's list shows today's work, so the day before and exam day say only what was done.
  private var work: String? {
    let parts = [
      sessionsDone > 0
        ? String(
          localized: "\(sessionsDone) days of study", table: "Exam",
          locale: .appLanguage, comment: "Days the learner studied before the exam, in \"… done.\"")
        : nil,
      mocksTaken > 0
        ? String(
          localized: "\(mocksTaken) mock exams", table: "Exam",
          locale: .appLanguage,
          comment: "Mock exams the learner took before the exam, in \"… done.\"")
        : nil,
    ].compactMap(\.self)

    return parts.isEmpty
      ? nil
      : String(
        localized: "\(parts.formatted(.list(type: .and))) done.", table: "Exam",
        comment: "What the learner did before the exam: days of study, mock exams or both")
  }

}

extension ExamView.ChecklistItem {
  fileprivate var label: String {
    switch self {
    case .documents:
      String(
        localized: "Photo ID and your registration card", table: "Exam", comment: "Checklist")
    case .blackPen:
      String(localized: "A black pen with a clear barrel", table: "Exam", comment: "Checklist")
    case .route:
      String(localized: "Your route there, with time to spare", table: "Exam", comment: "Checklist")
    case .examTime:
      String(
        localized: "When the gates close and the exam starts", table: "Exam", comment: "Checklist")
    case .sleep:
      String(localized: "A good night’s sleep", table: "Exam", comment: "Checklist")
    case .materials:
      String(
        localized: "What your teacher lets you bring, like a pen or a calculator", table: "Exam",
        comment: "Checklist")
    }
  }
}

/// An exam's start time, as its notice gives it ("13:30"), in the device's clock.
func examTimeOfDay(_ text: String) -> String? {
  let parts = text.split(separator: ":").compactMap { Int($0) }

  guard parts.count >= 2, (0..<24).contains(parts[0]), (0..<60).contains(parts[1]) else {
    return nil
  }

  return PlanDate.timeOfDay(minutes: parts[0] * 60 + parts[1])
}
